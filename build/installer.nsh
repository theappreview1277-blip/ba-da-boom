; Extra install steps, included by electron-builder's NSIS template.

; electron-builder records the install folder only under its own key. Windows
; "Installed apps" and other tools read it from the uninstall key, so write it
; there too (the uninstaller deletes that whole key).
;
; The VST3 and CLAP plugins come with the app (resources\plugins) and are copied to the
; per-user plugin folders that DAWs scan (Steinberg's and CLAP's per-user locations), so
; no administrator rights are needed. A DAW that has the plugin open keeps its old copy
; until it is closed.
!macro customInstall
  WriteRegStr SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" InstallLocation "$INSTDIR"
  ; The plugins look here for the kits installed with the app (plugin/src/Editor.cpp, appResources).
  ; The key keeps the app's first name, Ba-da-boom, so plugins from before the rename find it too.
  WriteRegStr SHELL_CONTEXT "Software\Ba-da-boom" InstallLocation "$INSTDIR"
  ; badaboom:// beat links (Share a beat > Copy link) open the app with the link. The "--" ends
  ; command-line switches, so nothing in a link can be read as one.
  WriteRegStr SHELL_CONTEXT "Software\Classes\badaboom" "" "URL:Flint beat"
  WriteRegStr SHELL_CONTEXT "Software\Classes\badaboom" "URL Protocol" ""
  WriteRegStr SHELL_CONTEXT "Software\Classes\badaboom\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHELL_CONTEXT "Software\Classes\badaboom\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" -- "%1"'
  ; Before 0.1.8 the app and plugins were called Ba-da-boom. The plugins keep their ids, so the
  ; old copies are taken away (only when a new one replaces them) or a DAW would list it twice.
  IfFileExists "$INSTDIR\resources\plugins\Flint.vst3\*.*" 0 +6
    RMDir /r "$LOCALAPPDATA\Programs\Common\VST3\Ba-da-boom.vst3"
    CreateDirectory "$LOCALAPPDATA\Programs\Common\VST3"
    RMDir /r "$LOCALAPPDATA\Programs\Common\VST3\Flint.vst3"
    CopyFiles /SILENT "$INSTDIR\resources\plugins\Flint.vst3" "$LOCALAPPDATA\Programs\Common\VST3"
    ; Explorer shows the bundle's own icon (desktop.ini + Plugin.ico) only on a system folder.
    SetFileAttributes "$LOCALAPPDATA\Programs\Common\VST3\Flint.vst3" SYSTEM
  IfFileExists "$INSTDIR\resources\plugins\Flint.clap" 0 +4
    Delete "$LOCALAPPDATA\Programs\Common\CLAP\Ba-da-boom.clap"
    CreateDirectory "$LOCALAPPDATA\Programs\Common\CLAP"
    CopyFiles /SILENT "$INSTDIR\resources\plugins\Flint.clap" "$LOCALAPPDATA\Programs\Common\CLAP"
!macroend

!macro customUnInstall
  DeleteRegKey SHELL_CONTEXT "Software\Ba-da-boom"
  DeleteRegKey SHELL_CONTEXT "Software\Classes\badaboom"
  RMDir /r "$LOCALAPPDATA\Programs\Common\VST3\Flint.vst3"
  Delete "$LOCALAPPDATA\Programs\Common\CLAP\Flint.clap"
!macroend
