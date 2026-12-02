; Cấp phép offline HAK v4 trong Setup (electron-builder nạp tự động build/installer.nsh).
;
; 1) Trang chọn cách cài (chỉ khi cài có giao diện):
;      - "Cài mới": thông tin công ty trong app = đúng thông tin trong giấy phép HAK, không đối chiếu dữ liệu cũ.
;      - "Cập nhật / thay đổi": giữ dữ liệu hiện có; app đối chiếu MÃ SỐ THUẾ trong giấy phép với dữ liệu và từ chối nếu khác công ty.
;    Mặc định: "Cập nhật" nếu thư mục cài đã có app, ngược lại "Cài mới".
; 2) Sau khi chép file: đặt dấu "cần phê duyệt" (nội dung = lựa chọn) rồi chạy app ở chế độ --hak-enroll-install để người cài gửi mã yêu cầu HAK4. và nạp HAKA4 + .haksetup.
;    Dấu nằm cùng thư mục giấy phép của app (%LOCALAPPDATA%\HAK\LuongOffline): dù người cài hủy hay bước này không chạy, app KHÔNG mở cho tới khi được phê duyệt lại.
; Cài im lặng (/S, dùng cho triển khai và CI) bỏ qua cả hai; app vẫn tự chặn khi chưa có giấy phép hợp lệ và đối chiếu mã số thuế như chế độ cập nhật.
!include "nsDialogs.nsh"
!include "LogicLib.nsh"

; Các biến chỉ khai báo ở lượt dựng Setup: lượt dựng trình gỡ cài (BUILD_UNINSTALLER) không dùng chúng, mà electron-builder coi cảnh báo 6001 (biến không dùng) là lỗi.
!ifndef BUILD_UNINSTALLER
  Var HakRadioNew
  Var HakRadioUpdate
  Var HakInstallMode

  Function .onInstFailed
    Delete "$LOCALAPPDATA\HAK\LuongOffline\setup-running.lock"
  FunctionEnd

  Function .onGUIEnd
    Delete "$LOCALAPPDATA\HAK\LuongOffline\setup-running.lock"
  FunctionEnd
!endif

!macro customInit
  ; Ngăn 2 bộ cài chạy đồng thời bằng Mutex toàn cục
  System::Call 'kernel32::CreateMutex(i 0, i 0, t "Global\HAK_LuongOffline_Setup_Mutex") i .r1 ?e'
  Pop $0
  ${If} $0 == 183
    ${If} ${Silent}
      SetErrorLevel 32
      Quit
    ${Else}
      MessageBox MB_OK|MB_ICONEXCLAMATION "Một trình cài đặt ${PRODUCT_NAME} khác đang chạy."
      Quit
    ${EndIf}
  ${EndIf}

  ; Kiểm tra app có đang chạy hay không — KHÔNG force-kill tiến trình đang ghi dữ liệu.
  hakCheckRunning:
    nsExec::ExecToStack 'cmd /C tasklist /FI "IMAGENAME eq ${APP_EXECUTABLE_FILENAME}" /NH | find /I "${APP_EXECUTABLE_FILENAME}"'
    Pop $0
    Pop $1
    ${If} $0 == 0
      ${If} ${Silent}
        SetErrorLevel 32
        Quit
      ${Else}
        MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Ứng dụng ${PRODUCT_NAME} đang chạy. Vui lòng lưu dữ liệu và đóng ứng dụng trước khi tiếp tục cài đặt." IDRETRY hakCheckRunning
        Quit
      ${EndIf}
    ${EndIf}

  ; Cấp khóa Setup<->App để ngăn app mở hoặc ghi dữ liệu trong lúc Setup đang chép tệp.
  CreateDirectory "$LOCALAPPDATA\HAK\LuongOffline"
  FileOpen $0 "$LOCALAPPDATA\HAK\LuongOffline\setup-running.lock" w
  ${If} $0 != ""
    FileWrite $0 "HAK_SETUP_RUNNING"
    FileClose $0
  ${EndIf}
!macroend

!macro customPageAfterChangeDir
  Page custom HakModePageCreate HakModePageLeave

  Function HakModePageCreate
    nsDialogs::Create 1018
    Pop $0
    ${If} $0 == error
      Abort
    ${EndIf}
    ${NSD_CreateLabel} 0 0 100% 28u "Chọn cách cài đặt Tính Lương HAK:"
    Pop $0
    ${NSD_CreateRadioButton} 0 32u 100% 14u "Cài mới: thông tin công ty trong ứng dụng lấy đúng theo giấy phép HAK"
    Pop $HakRadioNew
    ${NSD_CreateRadioButton} 0 52u 100% 24u "Cập nhật / thay đổi: giữ dữ liệu hiện có; ứng dụng đối chiếu mã số thuế trong giấy phép với dữ liệu và từ chối nếu khác công ty"
    Pop $HakRadioUpdate
    ${If} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      ${NSD_Check} $HakRadioUpdate
    ${Else}
      ${NSD_Check} $HakRadioNew
    ${EndIf}
    nsDialogs::Show
  FunctionEnd

  Function HakModePageLeave
    ${NSD_GetState} $HakRadioNew $0
    ${If} $0 == ${BST_CHECKED}
      StrCpy $HakInstallMode "new"
    ${Else}
      StrCpy $HakInstallMode "update"
    ${EndIf}
  FunctionEnd
!macroend

!macro customInstall
  ; Đã chép xong tệp cài đặt — nhả khóa Setup trước khi chạy bước kích hoạt hoặc kết thúc.
  Delete "$LOCALAPPDATA\HAK\LuongOffline\setup-running.lock"
  ${ifNot} ${Silent}
    CreateDirectory "$LOCALAPPDATA\HAK\LuongOffline"
    ${If} $HakInstallMode == "new"
    ${OrIfNot} ${FileExists} "$LOCALAPPDATA\HAK\LuongOffline\license.hak"
      FileOpen $0 "$LOCALAPPDATA\HAK\LuongOffline\install-pending" w
      FileWrite $0 "$HakInstallMode"
      FileClose $0
      ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --hak-enroll-install' $1
      ${If} $1 != 0
        MessageBox MB_OK|MB_ICONEXCLAMATION "Chưa kích hoạt giấy phép HAK. Ứng dụng đã được cài nhưng sẽ chỉ mở sau khi bạn nhập mã phản hồi và file .haksetup do HAK cấp."
      ${EndIf}
    ${EndIf}
  ${endIf}
!macroend
