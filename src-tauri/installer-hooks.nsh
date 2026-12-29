; Windows remembers a program's icon by its path, so an update would keep showing the old one.
; This is SHChangeNotify(SHCNE_ASSOCCHANGED), which makes Windows read the icons again.
!macro NSIS_HOOK_POSTINSTALL
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
