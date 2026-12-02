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
!include "StrFunc.nsh"

; Các biến chỉ khai báo ở lượt dựng Setup: lượt dựng trình gỡ cài (BUILD_UNINSTALLER) không dùng chúng, mà electron-builder coi cảnh báo 6001 (biến không dùng) là lỗi.
!ifndef BUILD_UNINSTALLER
  Var HakRadioNew
  Var HakRadioUpdate
  Var HakInstallMode
  Var HakSetupHandle
  ${Using:StrFunc} StrCase
  ${Using:StrFunc} StrStr

  Function HakReleaseSetupLock
    ${If} $HakSetupHandle != ""
      System::Call 'kernel32::CloseHandle(p $HakSetupHandle)'
      StrCpy $HakSetupHandle ""
    ${EndIf}
  FunctionEnd

  ; customHeader chạy sau common.nsh, nơi electron-builder định nghĩa tên tệp app.
  !macro customHeader
  Function HakAppState
    nsExec::ExecToStack 'tasklist /FI "IMAGENAME eq ${APP_EXECUTABLE_FILENAME}" /FO CSV /NH'
    Pop $0
    Pop $1
    ${If} $0 != 0
      Push "error"
      Return
    ${EndIf}
    ${StrCase} $1 "$1" "L"
    ${StrCase} $0 "${APP_EXECUTABLE_FILENAME}" "L"
    ${StrStr} $0 "$1" '$\"$0$\"'
    ${If} $0 == ""
      Push "closed"
    ${Else}
      Push "running"
    ${EndIf}
  FunctionEnd
  !macroend

  ; Thay bước mặc định của electron-builder có thể ép dừng tiến trình khi nâng cấp.
  !macro customCheckAppRunning
    Call HakAppState
    Pop $0
    ${If} $0 != "closed"
      ${IfNot} ${Silent}
        MessageBox MB_OK|MB_ICONEXCLAMATION "Không xác nhận được ứng dụng đã đóng. Vui lòng lưu dữ liệu, đóng ứng dụng và chạy lại bộ cài."
      ${EndIf}
      Call HakReleaseSetupLock
      SetErrorLevel 32
      Quit
    ${EndIf}
  !macroend

  Function .onInstFailed
    Call HakReleaseSetupLock
  FunctionEnd

  Function .onGUIEnd
    Call HakReleaseSetupLock
  FunctionEnd
!endif

!macro customInit
  ; Ngăn 2 bộ cài chạy đồng thời bằng Mutex toàn cục
  System::Call 'kernel32::CreateMutexW(p 0, i 0, w "Global\HAK_LuongOffline_Setup_Mutex") p .r1 ?e'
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

  ${If} $1 == 0
    Goto hakLockError
  ${EndIf}

  ; Để người dùng lưu trước khi yêu cầu đóng app. Kiểm lại sau khi giữ khóa.
  hakCheckRunning:
    Call HakAppState
    Pop $0
    StrCmp $0 "error" hakLockError
    StrCmp $0 "running" hakAppRunning

    CreateDirectory "$LOCALAPPDATA\HAK\LuongOffline"
    ; OPEN_ALWAYS, không chia sẻ handle, DELETE_ON_CLOSE. Windows nhả khóa cả khi Setup bị dừng.
    ; Mutex giữ riêng quyền tiếp quản marker cũ còn sót lại.
    System::Call 'kernel32::CreateFileW(w "$LOCALAPPDATA\HAK\LuongOffline\setup-running.lock", i 0x40010000, i 0, p 0, i 4, i 0x04000100, p 0) p .r0'
    StrCmp $0 "-1" hakLockError
    StrCmp $0 "0" hakLockError
    StrCpy $HakSetupHandle $0
    Call HakAppState
    Pop $0
    StrCmp $0 "closed" hakLocked
    Call HakReleaseSetupLock
    StrCmp $0 "error" hakLockError

  hakAppRunning:
    ${If} ${Silent}
      SetErrorLevel 32
      Quit
    ${Else}
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Ứng dụng ${PRODUCT_NAME} đang chạy. Vui lòng lưu dữ liệu và đóng ứng dụng trước khi tiếp tục cài đặt." IDRETRY hakCheckRunning
      Quit
    ${EndIf}

  hakLockError:
    ${IfNot} ${Silent}
      MessageBox MB_OK|MB_ICONEXCLAMATION "Không xác nhận được ứng dụng đã đóng hoặc không tạo được khóa cài đặt. Bộ cài sẽ dừng."
    ${EndIf}
    SetErrorLevel 32
    Quit

  hakLocked:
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
  ; Đã chép xong tệp. Giữ khóa đến khi đã đặt dấu cần kích hoạt.
  ${ifNot} ${Silent}
    CreateDirectory "$LOCALAPPDATA\HAK\LuongOffline"
    ${If} $HakInstallMode == "new"
    ${OrIfNot} ${FileExists} "$LOCALAPPDATA\HAK\LuongOffline\license.hak"
      FileOpen $0 "$LOCALAPPDATA\HAK\LuongOffline\install-pending" w
      FileWrite $0 "$HakInstallMode"
      FileClose $0
      Call HakReleaseSetupLock
      ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --hak-enroll-install' $1
      ${If} $1 != 0
        MessageBox MB_OK|MB_ICONEXCLAMATION "Chưa kích hoạt giấy phép HAK. Ứng dụng đã được cài nhưng sẽ chỉ mở sau khi bạn nhập mã phản hồi và file .haksetup do HAK cấp."
      ${EndIf}
    ${EndIf}
  ${endIf}
  Call HakReleaseSetupLock
!macroend
