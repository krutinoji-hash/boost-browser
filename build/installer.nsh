; Регистрация Boost Browser в Windows как браузера (Параметры -> Приложения -> Приложения по умолчанию)
!macro customInstall
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\BoostBrowser" "" "Boost Browser"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\BoostBrowser\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\BoostBrowser\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\BoostBrowser\Capabilities" "ApplicationName" "Boost Browser"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\BoostBrowser\Capabilities" "ApplicationDescription" "Boost Browser"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\BoostBrowser\Capabilities" "ApplicationIcon" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\BoostBrowser\Capabilities\URLAssociations" "http" "BoostBrowserURL"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\BoostBrowser\Capabilities\URLAssociations" "https" "BoostBrowserURL"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\BoostBrowser\Capabilities\FileAssociations" ".htm" "BoostBrowserHTML"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\BoostBrowser\Capabilities\FileAssociations" ".html" "BoostBrowserHTML"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\BoostBrowser\Capabilities\FileAssociations" ".xhtml" "BoostBrowserHTML"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\BoostBrowser\Capabilities\FileAssociations" ".xht" "BoostBrowserHTML"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\BoostBrowser\Capabilities\FileAssociations" ".svg" "BoostBrowserHTML"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\BoostBrowser\Capabilities\FileAssociations" ".pdf" "BoostBrowserHTML"
  WriteRegStr HKCU "Software\RegisteredApplications" "BoostBrowser" "Software\Clients\StartMenuInternet\BoostBrowser\Capabilities"

  WriteRegStr HKCU "Software\Classes\BoostBrowserURL" "" "Boost Browser URL"
  WriteRegStr HKCU "Software\Classes\BoostBrowserURL" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\BoostBrowserURL\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr HKCU "Software\Classes\BoostBrowserURL\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'

  WriteRegStr HKCU "Software\Classes\BoostBrowserHTML" "" "Boost Browser HTML Document"
  WriteRegStr HKCU "Software\Classes\BoostBrowserHTML\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr HKCU "Software\Classes\BoostBrowserHTML\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
!macroend

!macro customUnInstall
  DeleteRegKey HKCU "Software\Clients\StartMenuInternet\BoostBrowser"
  DeleteRegValue HKCU "Software\RegisteredApplications" "BoostBrowser"
  DeleteRegKey HKCU "Software\Classes\BoostBrowserURL"
  DeleteRegKey HKCU "Software\Classes\BoostBrowserHTML"
!macroend
