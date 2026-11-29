; Cấp phép offline HAK v4 trong Setup (electron-builder nạp tự động build/installer.nsh).
; Cài có giao diện: đặt dấu "cần phê duyệt" rồi chạy app ở chế độ --hak-enroll-install để người cài gửi mã yêu cầu và nạp HAKA4 + .haksetup.
; Dấu này nằm cùng thư mục giấy phép của app (%LOCALAPPDATA%\HAK\LuongOffline): dù người cài hủy hay bước này không chạy, app KHÔNG mở cho tới khi được phê duyệt lại.
; Cài im lặng (/S, dùng cho triển khai và CI) bỏ qua bước này; app vẫn tự chặn khi chưa có giấy phép hợp lệ.
!macro customInstall
  ${ifNot} ${Silent}
    CreateDirectory "$LOCALAPPDATA\HAK\LuongOffline"
    FileOpen $0 "$LOCALAPPDATA\HAK\LuongOffline\install-pending" w
    FileClose $0
    ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --hak-enroll-install' $1
    ${If} $1 != 0
      MessageBox MB_OK|MB_ICONEXCLAMATION "Chưa kích hoạt giấy phép HAK. Ứng dụng đã được cài nhưng sẽ chỉ mở sau khi bạn nhập mã phản hồi và file .haksetup do HAK cấp."
    ${EndIf}
  ${endIf}
!macroend
