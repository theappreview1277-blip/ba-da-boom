// A small CLAP host for the end-to-end tests: loads the built .clap the way a DAW does
// (through the CLAP API, not JUCE), gives it a project, plays it with the transport running,
// and opens its screen. The CLAP twin of host_test.cpp.
//
//   bdb_clap_host_test <plugin.clap> <dir> [--editor seconds]
//
// <dir> holds project.txt (the app's project file) and model.json (its play model). Writes
// into <dir>: clap-mix.wav and clap-track1.wav (float stereo), and clap-host.json.
#include <juce_audio_formats/juce_audio_formats.h>
#include <juce_audio_processors/juce_audio_processors.h>
#include <juce_gui_basics/juce_gui_basics.h>
#include <clap/clap.h>
#include <cstdio>
#include <cstring>
#include <thread>

using namespace juce;

namespace {
// --- The host side of CLAP: nothing the plugin may ask for is required. ---
const void* hostGetExtension(const clap_host*, const char*) { return nullptr; }
void hostRequestRestart(const clap_host*) {}
void hostRequestProcess(const clap_host*) {}
std::atomic<bool> callbackRequested{false};
void hostRequestCallback(const clap_host*) { callbackRequested = true; }

const clap_host kHost{CLAP_VERSION_INIT, nullptr, "bdb_clap_host_test", "Flint tests", "", "1", hostGetExtension, hostRequestRestart, hostRequestProcess, hostRequestCallback};

// --- Event lists ---
struct InEvents {
    std::vector<std::vector<uint8_t>> events;
    clap_input_events list{this, size, get};
    static uint32_t size(const clap_input_events* l) { return static_cast<uint32_t>(static_cast<const InEvents*>(l->ctx)->events.size()); }
    static const clap_event_header* get(const clap_input_events* l, uint32_t i) { return reinterpret_cast<const clap_event_header*>(static_cast<const InEvents*>(l->ctx)->events[i].data()); }
    template <class T>
    void add(const T& e) {
        std::vector<uint8_t> b(sizeof(T));
        std::memcpy(b.data(), &e, sizeof(T));
        events.push_back(std::move(b));
    }
};
struct OutEvents {
    int noteOns = 0, noteOffs = 0;
    clap_output_events list{this, push};
    static bool push(const clap_output_events* l, const clap_event_header* e) {
        auto* self = static_cast<OutEvents*>(l->ctx);
        if (e->space_id != CLAP_CORE_EVENT_SPACE_ID) return true;
        if (e->type == CLAP_EVENT_NOTE_ON) self->noteOns++;
        if (e->type == CLAP_EVENT_NOTE_OFF) self->noteOffs++;
        if (e->type == CLAP_EVENT_MIDI) {
            const auto* m = reinterpret_cast<const clap_event_midi*>(e);
            const int status = m->data[0] & 0xf0;
            if (status == 0x90 && m->data[2] > 0) self->noteOns++;
            else if (status == 0x80 || (status == 0x90 && m->data[2] == 0)) self->noteOffs++;
        }
        return true;
    }
};

// --- State streams ---
struct ReadStream {
    const MemoryBlock& data;
    size_t pos = 0;
    clap_istream s{this, read};
    explicit ReadStream(const MemoryBlock& d) : data(d) {}
    static int64_t read(const clap_istream* s, void* buffer, uint64_t size) {
        auto* self = static_cast<ReadStream*>(s->ctx);
        const auto n = std::min<uint64_t>(size, self->data.getSize() - self->pos);
        std::memcpy(buffer, static_cast<const char*>(self->data.getData()) + self->pos, n);
        self->pos += n;
        return static_cast<int64_t>(n);
    }
};
struct WriteStream {
    MemoryBlock data;
    clap_ostream s{this, write};
    static int64_t write(const clap_ostream* s, const void* buffer, uint64_t size) {
        static_cast<WriteStream*>(s->ctx)->data.append(buffer, size);
        return static_cast<int64_t>(size);
    }
};

void writeWav(const File& f, const AudioBuffer<float>& b, double rate) {
    f.deleteFile();
    WavAudioFormat wav;
    std::unique_ptr<OutputStream> out(f.createOutputStream().release());
    auto w = wav.createWriterFor(out, AudioFormatWriterOptions{}.withSampleRate(rate).withNumChannels(b.getNumChannels()).withBitsPerSample(32).withSampleFormat(AudioFormatWriterOptions::SampleFormat::floatingPoint));
    if (w) w->writeFromAudioSampleBuffer(b, 0, b.getNumSamples());
}

double residualDb(const AudioBuffer<float>& a, const AudioBuffer<float>& b) {
    double sig = 0, res = 0;
    for (int c = 0; c < 2; c++)
        for (int i = 0; i < std::min(a.getNumSamples(), b.getNumSamples()); i++) {
            const double x = a.getSample(c, i), y = b.getSample(c, i);
            sig += x * x;
            res += (x - y) * (x - y);
        }
    return 10 * std::log10(res / std::max(sig, 1e-30) + 1e-30);
}

/** One loaded plugin instance, driven through the CLAP API. */
struct Instance {
    const clap_plugin* p = nullptr;
    const clap_plugin_audio_ports* ports = nullptr;
    const clap_plugin_note_ports* notes = nullptr;
    const clap_plugin_params* params = nullptr;
    const clap_plugin_state* state = nullptr;
    const clap_plugin_gui* gui = nullptr;
    std::vector<uint32_t> outChannels;
    bool active = false;

    Instance(const clap_plugin_factory* f, const char* id) {
        p = f->create_plugin(f, &kHost, id);
        if (!p || !p->init(p)) {
            p = nullptr;
            return;
        }
        ports = static_cast<const clap_plugin_audio_ports*>(p->get_extension(p, CLAP_EXT_AUDIO_PORTS));
        notes = static_cast<const clap_plugin_note_ports*>(p->get_extension(p, CLAP_EXT_NOTE_PORTS));
        params = static_cast<const clap_plugin_params*>(p->get_extension(p, CLAP_EXT_PARAMS));
        state = static_cast<const clap_plugin_state*>(p->get_extension(p, CLAP_EXT_STATE));
        gui = static_cast<const clap_plugin_gui*>(p->get_extension(p, CLAP_EXT_GUI));
        if (ports)
            for (uint32_t i = 0; i < ports->count(p, false); i++) {
                clap_audio_port_info info{};
                ports->get(p, i, false, &info);
                outChannels.push_back(info.channel_count);
            }
    }
    ~Instance() {
        if (!p) return;
        if (active) {
            p->stop_processing(p);
            p->deactivate(p);
        }
        p->destroy(p);
    }
    bool activate(double rate, int block) {
        active = p->activate(p, rate, 1, static_cast<uint32_t>(block)) && p->start_processing(p);
        return active;
    }
    bool load(const MemoryBlock& m) {
        ReadStream r(m);
        return state && state->load(p, &r.s);
    }
    MemoryBlock save() {
        WriteStream w;
        if (state) state->save(p, &w.s);
        return w.data;
    }
    clap_id paramId(const String& name) {
        if (!params) return CLAP_INVALID_ID;
        for (uint32_t i = 0; i < params->count(p); i++) {
            clap_param_info info{};
            params->get_info(p, i, &info);
            if (name == info.name) return info.id;
        }
        return CLAP_INVALID_ID;
    }
};

struct Rendered {
    AudioBuffer<float> mix, track1;
    int noteOns = 0, noteOffs = 0;
};

/** Plays `seconds` from beat 0 in blocks of `block`, with `params` set at the start.
    `ports` limits the output ports passed and `transport` false passes none, as some hosts do. */
Rendered render(Instance& in, double rate, double bpm, double seconds, int block, std::vector<std::pair<clap_id, double>> params = {}, size_t ports = SIZE_MAX, bool transport = true) {
    const int total = static_cast<int>(seconds * rate);
    std::vector<std::vector<float>> storage;
    std::vector<std::vector<float*>> ptrs(in.outChannels.size());
    std::vector<clap_audio_buffer> outs(in.outChannels.size());
    for (size_t b = 0; b < in.outChannels.size(); b++) {
        for (uint32_t c = 0; c < in.outChannels[b]; c++) storage.emplace_back(static_cast<size_t>(block));
    }
    size_t k = 0;
    for (size_t b = 0; b < in.outChannels.size(); b++) {
        for (uint32_t c = 0; c < in.outChannels[b]; c++) ptrs[b].push_back(storage[k++].data());
        outs[b] = clap_audio_buffer{ptrs[b].data(), nullptr, in.outChannels[b], 0, 0};
    }
    Rendered r;
    r.mix.setSize(2, total);
    r.track1.setSize(2, total);
    auto run = [&](int64_t frame, int n, bool playing, bool first) {
        clap_event_transport t{};
        t.header = {sizeof(t), 0, CLAP_CORE_EVENT_SPACE_ID, CLAP_EVENT_TRANSPORT, 0};
        t.flags = CLAP_TRANSPORT_HAS_TEMPO | CLAP_TRANSPORT_HAS_BEATS_TIMELINE | CLAP_TRANSPORT_HAS_SECONDS_TIMELINE | CLAP_TRANSPORT_HAS_TIME_SIGNATURE | (playing ? CLAP_TRANSPORT_IS_PLAYING : 0);
        const double beats = frame / rate * bpm / 60;
        t.song_pos_beats = static_cast<clap_beattime>(std::llround(beats * CLAP_BEATTIME_FACTOR));
        t.song_pos_seconds = static_cast<clap_sectime>(std::llround(frame / rate * CLAP_SECTIME_FACTOR));
        t.tempo = bpm;
        t.bar_start = static_cast<clap_beattime>(std::llround(std::floor(beats / 4) * 4 * CLAP_BEATTIME_FACTOR));
        t.bar_number = static_cast<int32_t>(beats / 4);
        t.tsig_num = 4;
        t.tsig_denom = 4;
        InEvents ev;
        if (first)
            for (auto [id, v] : params) {
                clap_event_param_value e{};
                e.header = {sizeof(e), 0, CLAP_CORE_EVENT_SPACE_ID, CLAP_EVENT_PARAM_VALUE, 0};
                e.param_id = id;
                e.note_id = -1;
                e.port_index = -1;
                e.channel = -1;
                e.key = -1;
                e.value = v;
                ev.add(e);
            }
        OutEvents out;
        for (auto& s : storage) std::fill(s.begin(), s.end(), 0.f);
        clap_process pr{};
        pr.steady_time = frame;
        pr.frames_count = static_cast<uint32_t>(n);
        pr.transport = transport ? &t : nullptr;
        pr.audio_outputs = outs.data();
        pr.audio_outputs_count = static_cast<uint32_t>(std::min(ports, outs.size()));
        pr.in_events = &ev.list;
        pr.out_events = &out.list;
        in.p->process(in.p, &pr);
        r.noteOns += out.noteOns;
        r.noteOffs += out.noteOffs;
    };
    for (int done = 0; done < total; done += block) {
        const int n = std::min(block, total - done);
        run(done, n, true, done == 0);
        for (int c = 0; c < 2; c++) {
            if (!outs.empty() && outs[0].channel_count > static_cast<uint32_t>(c)) std::memcpy(r.mix.getWritePointer(c, done), outs[0].data32[c], sizeof(float) * static_cast<size_t>(n));
            if (outs.size() > 1 && outs[1].channel_count > static_cast<uint32_t>(c)) std::memcpy(r.track1.getWritePointer(c, done), outs[1].data32[c], sizeof(float) * static_cast<size_t>(n));
        }
    }
    // The transport stops: every note still sounding is let go.
    run(total, block, false, false);
    return r;
}
}  // namespace

int main(int argc, char** argv) {
    if (argc < 3) {
        std::fprintf(stderr, "usage: bdb_clap_host_test plugin.clap dir [--editor seconds]\n");
        return 2;
    }
    ScopedJuceInitialiser_GUI juceGui;
    const File pluginFile(File::getCurrentWorkingDirectory().getChildFile(argv[1]));
    const File dir(File::getCurrentWorkingDirectory().getChildFile(argv[2]));
    const double editorSeconds = argc >= 5 && String(argv[3]) == "--editor" ? String(argv[4]).getDoubleValue() : 0;
    auto report = std::make_unique<DynamicObject>();
    auto finish = [&](const String& error) {
        if (error.isNotEmpty()) {
            report->setProperty("error", error);
            std::fprintf(stderr, "%s\n", error.toRawUTF8());
        }
        dir.getChildFile("clap-host.json").replaceWithText(JSON::toString(var(report.release())));
        return error.isEmpty() ? 0 : 1;
    };

    // A .clap is a library (on macOS a bundle; not tested here).
    DynamicLibrary lib;
    if (!lib.open(pluginFile.getFullPathName())) return finish("The library did not load: " + pluginFile.getFullPathName());
    const auto* entry = static_cast<const clap_plugin_entry*>(lib.getFunction("clap_entry"));
    if (!entry) return finish("No clap_entry in the library");
    if (!entry->init(pluginFile.getFullPathName().toRawUTF8())) return finish("clap_entry init failed");
    struct Deinit {
        const clap_plugin_entry* e;
        ~Deinit() { e->deinit(); }
    } deinit{entry};
    const auto* factory = static_cast<const clap_plugin_factory*>(entry->get_factory(CLAP_PLUGIN_FACTORY_ID));
    if (!factory || factory->get_plugin_count(factory) < 1) return finish("No plugins in the CLAP factory");
    const auto* desc = factory->get_plugin_descriptor(factory, 0);
    report->setProperty("id", desc->id);
    report->setProperty("name", desc->name);
    report->setProperty("version", desc->version);
    bool instrument = false;
    for (const char* const* f = desc->features; f && *f; f++) instrument |= std::strcmp(*f, CLAP_PLUGIN_FEATURE_INSTRUMENT) == 0;
    report->setProperty("isInstrument", instrument);

    const double rate = 44100;
    const int block = 512;
    {
        Instance plugin(factory, desc->id);
        if (!plugin.p) return finish("The plugin did not initialise");
        int channels = 0;
        for (auto c : plugin.outChannels) channels += static_cast<int>(c);
        report->setProperty("outputPorts", static_cast<int>(plugin.outChannels.size()));
        report->setProperty("outputChannels", channels);
        report->setProperty("noteIn", plugin.notes ? static_cast<int>(plugin.notes->count(plugin.p, true)) : 0);
        report->setProperty("noteOut", plugin.notes ? static_cast<int>(plugin.notes->count(plugin.p, false)) : 0);
        report->setProperty("parameters", plugin.params ? static_cast<int>(plugin.params->count(plugin.p)) : 0);
        report->setProperty("hasState", plugin.state != nullptr);
        report->setProperty("hasGui", plugin.gui != nullptr);

        // Added to a track with nothing saved, it plays the app's new-project beat.
        {
            Instance fresh(factory, desc->id);
            fresh.activate(rate, block);
            const auto d = render(fresh, rate, 120, 2.0, block);
            report->setProperty("freshEnergy", d.mix.getRMSLevel(0, 0, d.mix.getNumSamples()));
        }

        // The project, as the plugin keeps it in the host's project.
        const auto projectText = dir.getChildFile("project.txt").loadFileAsString();
        const auto modelText = dir.getChildFile("model.json").loadFileAsString();
        XmlElement root("Badaboom");
        root.setAttribute("version", 1);
        root.createNewChildElement("project")->addTextElement(projectText);
        root.createNewChildElement("model")->addTextElement(modelText);
        MemoryBlock state;
        AudioProcessor::copyXmlToBinary(root, state);
        report->setProperty("stateLoaded", plugin.load(state));
        if (!plugin.activate(rate, block)) return finish("The plugin did not activate");

        const auto model = JSON::parse(modelText);
        const double bpm = model["bpm"];
        const double seconds = 2 * 240 / bpm;  // two bars
        const auto a = render(plugin, rate, bpm, seconds, block);
        writeWav(dir.getChildFile("clap-mix.wav"), a.mix, rate);
        report->setProperty("noteOns", a.noteOns);
        report->setProperty("noteOffs", a.noteOffs);
        report->setProperty("frames", a.mix.getNumSamples());

        // Saved by the host and loaded into a fresh copy, it plays the same, in other block sizes too.
        const auto saved = plugin.save();
        auto xml = AudioProcessor::getXmlFromBinary(saved.getData(), static_cast<int>(saved.getSize()));
        report->setProperty("projectKept", xml && xml->getChildElementAllSubText("project", {}) == projectText);
        {
            Instance copy(factory, desc->id);
            copy.load(saved);
            copy.activate(rate, 256);
            const auto b = render(copy, rate, bpm, seconds, 256);
            report->setProperty("reloadResidualDb", residualDb(a.mix, b.mix));
        }
        {
            Instance odd(factory, desc->id);
            odd.load(saved);
            odd.activate(rate, 1024);
            const auto b = render(odd, rate, bpm, seconds, 997);
            report->setProperty("oddBlockResidualDb", residualDb(a.mix, b.mix));
        }
        {
            // A host that passes only the main output (Kore did) gets the same mix, and no crash.
            Instance mainOnly(factory, desc->id);
            mainOnly.load(saved);
            mainOnly.activate(rate, block);
            const auto b = render(mainOnly, rate, bpm, seconds, block, {}, 1);
            report->setProperty("mainOnlyResidualDb", residualDb(a.mix, b.mix));
            render(mainOnly, rate, bpm, seconds, block, {}, 1, false);  // no transport: must not crash
            report->setProperty("noTransportSurvived", true);
        }
        {
            // At 96 kHz it is the same beat, louder than silence and with every hit.
            Instance hi(factory, desc->id);
            hi.load(saved);
            hi.activate(96000, block);
            const auto b = render(hi, 96000, bpm, seconds, block);
            report->setProperty("hiRateEnergy", b.mix.getRMSLevel(0, 0, b.mix.getNumSamples()));
            report->setProperty("hiRateNoteOns", b.noteOns);
        }

        // Host automation: track 1 muted, by a parameter event.
        const auto mute = plugin.paramId("Track 1 mute");
        report->setProperty("muteParamFound", mute != CLAP_INVALID_ID);
        if (mute != CLAP_INVALID_ID) {
            const auto c = render(plugin, rate, bpm, seconds, block, {{mute, 1.0}});
            report->setProperty("track1Energy", a.track1.getRMSLevel(0, 0, a.track1.getNumSamples()));
            report->setProperty("mutedTrack1Energy", c.track1.getRMSLevel(0, block, c.track1.getNumSamples() - block));
            render(plugin, rate, bpm, block / rate, block, {{mute, 0.0}});
        }

        // The screen, in a host window, while an "audio thread" keeps the plugin running with the host stopped.
        if (editorSeconds > 0 && plugin.gui) {
#if JUCE_WINDOWS
            const char* api = CLAP_WINDOW_API_WIN32;
#elif JUCE_MAC
            const char* api = CLAP_WINDOW_API_COCOA;
#else
            const char* api = CLAP_WINDOW_API_X11;
#endif
            report->setProperty("guiApi", plugin.gui->is_api_supported(plugin.p, api, false));
            const bool created = plugin.gui->create(plugin.p, api, false);
            report->setProperty("editor", created);
            if (created) {
                uint32_t w = 0, h = 0;
                plugin.gui->get_size(plugin.p, &w, &h);
                report->setProperty("editorSize", String(w) + "x" + String(h));
                DocumentWindow window("Flint (CLAP)", Colours::black, 0);
                window.setUsingNativeTitleBar(true);
                window.setContentNonOwned(new Component(), false);
                window.setSize(static_cast<int>(w), static_cast<int>(h));
                window.setVisible(true);
                clap_window win{};
                win.api = api;
#if JUCE_WINDOWS
                win.win32 = window.getPeer()->getNativeHandle();
#elif JUCE_MAC
                win.cocoa = window.getPeer()->getNativeHandle();
#else
                win.x11 = reinterpret_cast<clap_xwnd>(window.getPeer()->getNativeHandle());
#endif
                report->setProperty("editorParented", plugin.gui->set_parent(plugin.p, &win));
                report->setProperty("editorShown", plugin.gui->show(plugin.p));
                std::atomic<bool> stop{false};
                std::thread audio([&] {
                    while (!stop) {
                        render(plugin, rate, bpm, 0, block);  // one stopped block
                        std::this_thread::sleep_for(std::chrono::microseconds(static_cast<int>(1e6 * block / rate)));
                    }
                });
                const auto until = Time::getMillisecondCounterHiRes() + editorSeconds * 1000;
                const auto out = File(SystemStats::getEnvironmentVariable("BDB_PLUGIN_TEST_OUT", {}));
                while (Time::getMillisecondCounterHiRes() < until && !(out.existsAsFile() && out.getSize() > 0)) {
                    MessageManager::getInstance()->runDispatchLoopUntil(50);
                    if (callbackRequested.exchange(false)) plugin.p->on_main_thread(plugin.p);
                }
                stop = true;
                audio.join();
                const auto after = plugin.save();
                auto x = AudioProcessor::getXmlFromBinary(after.getData(), static_cast<int>(after.getSize()));
                report->setProperty("projectAfterEditor", x ? x->getChildElementAllSubText("project", {}) : String());
                plugin.gui->hide(plugin.p);
                plugin.gui->destroy(plugin.p);
                delete window.getContentComponent();
            }
        }
    }
    return finish({});
}
