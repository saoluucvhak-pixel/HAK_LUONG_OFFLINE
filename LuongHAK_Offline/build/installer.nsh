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
!include "FileFunc.nsh"

; Kiểm tra đường dẫn lối tắt Desktop: mọi thư mục cha là junction/symlink/reparse point thì KHÔNG đọc, tạo, đổi tên hoặc xóa lối tắt.
; Cùng thuật toán với Confirm-Link trong setup-transaction.ps1. Lỗi khi kiểm tra = coi như không an toàn (fail closed).
; Kết quả: $0 = 0 (an toàn) hoặc khác 0 (bỏ qua). Dùng biến môi trường để không phải thoát ký tự trong đường dẫn.
!macro HakDesktopLinkCheck LINKVAR
  System::Call 'kernel32::SetEnvironmentVariableW(w "HAK_LNK_CHECK", w "${LINKVAR}")'
  nsExec::ExecToStack `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -Command "try { $$p=[IO.Path]::GetFullPath($$env:HAK_LNK_CHECK); for ($$c=$$p; $$c; $$c=[IO.Path]::GetDirectoryName($$c)) { try { $$a=[IO.File]::GetAttributes($$c) } catch { continue }; if ($$a -band 1024) { exit 40 } }; exit 0 } catch { exit 41 }"`
  Pop $0
  Pop $1
!macroend

!macro HakLogShortcutSkip LINKVAR
  DetailPrint "Bỏ qua lối tắt Desktop không bắt buộc vì đường dẫn đi qua junction/symlink/OneDrive: ${LINKVAR}"
  CreateDirectory "$LOCALAPPDATA\HAK\LuongOffline"
  ClearErrors
  FileOpen $2 "$LOCALAPPDATA\HAK\LuongOffline\setup-shortcut-skip-nsis.txt" a
  ${IfNot} ${Errors}
    FileSeek $2 0 END
    FileWriteUTF16LE $2 "Skipped optional Desktop shortcut (path traverses a junction or symlink; not read, created, changed or deleted): ${LINKVAR}$\r$\n"
    FileClose $2
  ${EndIf}
!macroend

; Các biến chỉ khai báo ở lượt dựng Setup: lượt dựng trình gỡ cài (BUILD_UNINSTALLER) không dùng chúng, mà electron-builder coi cảnh báo 6001 (biến không dùng) là lỗi.
!ifndef BUILD_UNINSTALLER
  Var HakRadioNew
  Var HakRadioUpdate
  Var HakInstallMode
  Var HakSetupHandle
  Var HakSetupMutex
  Var HakTxnStage
  Var HakTxnTarget
  Var HakTxnEnroll
  Var HakOldInstallDir
  Var HakDesktopSkip

  Function HakReleaseSetupLock
    ${If} $HakSetupHandle != ""
      System::Call 'kernel32::CloseHandle(p $HakSetupHandle)'
      StrCpy $HakSetupHandle ""
    ${EndIf}
  FunctionEnd

  Function HakReleaseSetupForActivation
    Call HakReleaseSetupLock
    ${If} $HakSetupMutex != ""
      System::Call 'kernel32::CloseHandle(p $HakSetupMutex)'
      StrCpy $HakSetupMutex ""
    ${EndIf}
  FunctionEnd

  ; customHeader chạy sau common.nsh, nơi electron-builder định nghĩa tên tệp app.
  !macro customHeader
  Function HakAppState
    nsExec::ExecToStack `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -Command "try { if ([Diagnostics.Process]::GetProcessesByName('${PRODUCT_FILENAME}').Count -gt 0) { exit 32 }; exit 0 } catch { exit 31 }"`
    Pop $0
    Pop $1
    ${If} $0 == 32
      Push "running"
    ${ElseIf} $0 == 0
      Push "closed"
    ${Else}
      Push "error"
    ${EndIf}
  FunctionEnd
  !macroend

  !macro HakRunTransaction ACTION
    DetailPrint "Setup transaction: ${ACTION}"
    !if "${ACTION}" == "Recover"
      nsExec::ExecToStack '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "$PLUGINSDIR\hak-setup-transaction.ps1" -Action Recover -StateRoot "$LOCALAPPDATA\HAK\LuongOffline" -InstallMode "$installMode" -InstallKey "${INSTALL_REGISTRY_KEY}" -UninstallKey "${UNINSTALL_REGISTRY_KEY}" -Executable "${APP_EXECUTABLE_FILENAME}" -Uninstaller "${UNINSTALL_FILENAME}"'
    !else
      nsExec::ExecToStack '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "$PLUGINSDIR\hak-setup-transaction.ps1" -Action ${ACTION} -StateRoot "$LOCALAPPDATA\HAK\LuongOffline" -Target "$HakTxnTarget" -Stage "$HakTxnStage" -InstallMode "$installMode" -Enrollment "$HakTxnEnroll" -InstallKey "${INSTALL_REGISTRY_KEY}" -UninstallKey "${UNINSTALL_REGISTRY_KEY}" -Executable "${APP_EXECUTABLE_FILENAME}" -Uninstaller "${UNINSTALL_FILENAME}" -ExpectedVersion "${VERSION}" -OldStart "$oldStartMenuLink" -NewStart "$newStartMenuLink" -OldDesktop "$oldDesktopLink" -NewDesktop "$newDesktopLink"'
    !endif
    Pop $0
    Pop $1
    ${If} $0 != 0
      DetailPrint "$1"
      FileOpen $2 "$LOCALAPPDATA\HAK\LuongOffline\setup-transaction-error.txt" a
      ${IfNot} ${Errors}
        FileWriteUTF16LE $2 "${ACTION}: $0 - $1$\r$\n"
        FileClose $2
      ${EndIf}
    ${EndIf}
  !macroend

  !macro HakFailPayload
    SetOutPath "$TEMP"
    !insertmacro HakRunTransaction Recover
    ${IfNot} ${Silent}
      MessageBox MB_OK|MB_ICONEXCLAMATION "Cài đặt chưa hoàn tất. Chạy lại bộ cài để kiểm tra và phục hồi chương trình."
    ${EndIf}
    Call HakReleaseSetupLock
    SetErrorLevel 1117
    Quit
  !macroend

  !macro HakStagePayload
    ReadRegStr $HakOldInstallDir SHCTX "${INSTALL_REGISTRY_KEY}" "InstallLocation"
    StrCpy $HakTxnTarget "$INSTDIR"
    System::Call 'kernel32::GetCurrentProcessId() i .r0'
    StrCpy $HakTxnStage "$HakTxnTarget.hak-stage-$0"
    !insertmacro HakRunTransaction Prepare
    ${If} $0 != 0
      !insertmacro HakFailPayload
    ${EndIf}
    StrCpy $INSTDIR "$HakTxnStage"
    SetOutPath "$INSTDIR"
    !ifdef UNINSTALLER_ICON
      File /oname=uninstallerIcon.ico "${UNINSTALLER_ICON}"
    !endif
    !insertmacro extractEmbeddedAppPackage
    ClearErrors
    File "/oname=${UNINSTALL_FILENAME}" "${UNINSTALLER_OUT_FILE}"
    ${If} ${Errors}
      !insertmacro HakFailPayload
    ${EndIf}
    ; Release Setup's working directory before renaming the payload directory.
    SetOutPath "$TEMP"
    StrCpy $INSTDIR "$HakTxnTarget"
    !insertmacro HakRunTransaction Verify
    ${If} $0 != 0
      !insertmacro HakFailPayload
    ${EndIf}
    Call HakAppState
    Pop $0
    ${If} $0 != "closed"
      !insertmacro HakFailPayload
    ${EndIf}
    ; Lối tắt Desktop là không bắt buộc: nếu đường dẫn không an toàn (ví dụ Desktop chuyển hướng vào OneDrive),
    ; bỏ qua nó, ghi log và vẫn cài/cập nhật. Lối tắt Start Menu giữ nguyên kiểm tra nghiêm ngặt.
    StrCpy $HakDesktopSkip "0"
    !insertmacro HakDesktopLinkCheck "$newDesktopLink"
    ${If} $0 != 0
      StrCpy $HakDesktopSkip "1"
      !insertmacro HakLogShortcutSkip "$newDesktopLink"
    ${EndIf}
    ${If} $HakDesktopSkip == "0"
    ${AndIf} "$oldDesktopLink" != "$newDesktopLink"
      !insertmacro HakDesktopLinkCheck "$oldDesktopLink"
      ${If} $0 != 0
        StrCpy $HakDesktopSkip "1"
        !insertmacro HakLogShortcutSkip "$oldDesktopLink"
      ${EndIf}
    ${EndIf}
    !insertmacro HakRunTransaction Activate
    ${If} $0 != 0
      !insertmacro HakFailPayload
    ${EndIf}
    ${If} $HakDesktopSkip == "1"
      ; electron-builder sẽ tạo/đổi tên lối tắt tại các biến này; trỏ vào tệp tạm vô hại trong $PLUGINSDIR.
      StrCpy $newDesktopLink "$PLUGINSDIR\hak-desktop-shortcut-skipped.lnk"
      StrCpy $oldDesktopLink "$PLUGINSDIR\hak-desktop-shortcut-skipped.lnk"
    ${EndIf}
    SetOutPath "$INSTDIR"
  !macroend

  !macro HakCommitPayload
    !insertmacro HakRunTransaction Commit
    ${If} $0 != 0
      SetOutPath "$TEMP"
      !insertmacro HakFailPayload
    ${EndIf}
    ${If} $HakOldInstallDir != ""
    ${AndIf} $HakOldInstallDir != $HakTxnTarget
    ${AndIf} ${FileExists} "$HakOldInstallDir\${APP_EXECUTABLE_FILENAME}"
    ${AndIfNot} ${FileExists} "$HakOldInstallDir\data.sqlite"
    ${AndIfNot} ${FileExists} "$HakOldInstallDir\data.json"
      RMDir /r "$HakOldInstallDir"
    ${EndIf}
  !macroend

  Function HakTargetHasSpace
    StrCpy $1 "$INSTDIR"
    hakQuerySpace:
      StrCpy $0 "$1" 1 -1
      ${If} $0 == ":"
        StrCpy $1 "$1\"
      ${EndIf}
      System::Call 'kernel32::GetDiskFreeSpaceExW(w r1, *l .r2, p 0, p 0) i .r0 ?e'
      Pop $3
      ${If} $0 == 0
        ; Thư mục đích có thể chưa tồn tại. Tìm thư mục cha trên cùng ổ đích.
        ${If} $3 == 2
        ${OrIf} $3 == 3
          ${GetParent} "$1" $2
          ${If} $2 != ""
          ${AndIf} $2 != $1
            StrCpy $1 "$2"
            Goto hakQuerySpace
          ${EndIf}
        ${EndIf}
        Push "error"
        Return
      ${EndIf}
    ; Dung lượng app đã giải nén do electron-builder cung cấp, cộng phần dành cho tệp cài.
    !ifdef APP_64_UNPACKED_SIZE
      StrCpy $3 "${APP_64_UNPACKED_SIZE}"
    !else ifdef APP_32_UNPACKED_SIZE
      StrCpy $3 "${APP_32_UNPACKED_SIZE}"
    !else
      StrCpy $3 "${APP_ARM64_UNPACKED_SIZE}"
    !endif
    IntOp $3 $3 + 16384
    System::Int64Op $3 * 1024
    Pop $3
    System::Int64Op $2 < $3
    Pop $0
    ${If} $0 == 0
      Push "ok"
    ${Else}
      Push "error"
    ${EndIf}
  FunctionEnd

  ; Thay bước mặc định của electron-builder có thể ép dừng tiến trình khi nâng cấp.
  !macro customCheckAppRunning
    !ifndef HAK_PAYLOAD_SHA256
      !error "Use npm run dist to build the transactional Setup"
    !endif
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
    ; electron-builder gọi bước này ngay trước khi gỡ tệp của bản cũ.
    Call HakTargetHasSpace
    Pop $0
    ${If} $0 != "ok"
      ${IfNot} ${Silent}
        MessageBox MB_OK|MB_ICONEXCLAMATION "Ổ cài đặt không đủ dung lượng trống hoặc không kiểm tra được dung lượng. Bản đang cài được giữ lại."
      ${EndIf}
      Call HakReleaseSetupLock
      SetErrorLevel 112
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
  StrCpy $HakSetupMutex $1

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
    Delete "$LOCALAPPDATA\HAK\LuongOffline\setup-transaction-error.txt"
    StrCpy $HakTxnTarget "-"
    StrCpy $HakTxnStage "-"
    StrCpy $HakTxnEnroll "none"
    StrCpy $oldStartMenuLink "-"
    StrCpy $newStartMenuLink "-"
    StrCpy $oldDesktopLink "-"
    StrCpy $newDesktopLink "-"
    InitPluginsDir
    SetOutPath "$PLUGINSDIR"
    File /oname=hak-setup-transaction.ps1 "${BUILD_RESOURCES_DIR}\setup-transaction.ps1"
    ClearErrors
    FileOpen $0 "$PLUGINSDIR\hak-setup-payload.sha256" w
    IfErrors hakLockError
    FileWrite $0 "${HAK_PAYLOAD_SHA256}"
    IfErrors hakLockError
    FileClose $0
    IfErrors hakLockError
    FileOpen $0 "$PLUGINSDIR\hak-uninstaller.sha256" w
    IfErrors hakLockError
    FileWrite $0 "${HAK_UNINSTALLER_SHA256}"
    IfErrors hakLockError
    FileClose $0
    IfErrors hakLockError
    ${If} ${FileExists} "$LOCALAPPDATA\HAK\LuongOffline\setup-transaction\journal.json"
      !insertmacro HakRunTransaction Recover
      ${If} $0 != 0
        ${IfNot} ${Silent}
          MessageBox MB_OK|MB_ICONEXCLAMATION "Chưa phục hồi được giao dịch cài đặt trước đó. Mã lỗi: $0."
        ${EndIf}
        Call HakReleaseSetupLock
        SetErrorLevel 1117
        Quit
      ${EndIf}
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
    StrCpy $HakTxnEnroll "none"
    ${If} $HakInstallMode == "new"
    ${OrIfNot} ${FileExists} "$LOCALAPPDATA\HAK\LuongOffline\license.haklic"
      StrCpy $HakTxnEnroll "$HakInstallMode"
    ${EndIf}
  FunctionEnd
!macroend

!macro customInstall
  ; Đã chép xong tệp. Giữ khóa đến khi đã đặt dấu cần kích hoạt.
  ${ifNot} ${Silent}
    ${If} $HakTxnEnroll != "none"
      Call HakReleaseSetupForActivation
      ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --hak-enroll-install' $1
      ${If} $1 != 0
        MessageBox MB_OK|MB_ICONEXCLAMATION "Chưa kích hoạt giấy phép HAK. Ứng dụng đã được cài nhưng sẽ chỉ mở sau khi bạn nhập mã phản hồi và file .haksetup do HAK cấp."
      ${EndIf}
    ${EndIf}
  ${endIf}
  Call HakReleaseSetupLock
!macroend

; Gỡ cài đặt: không xóa lối tắt Desktop qua đường dẫn bị chặn (junction/symlink/OneDrive). Chạy sau setLinkVars, trước bước xóa lối tắt của electron-builder.
!macro customUnInstall
  !insertmacro HakDesktopLinkCheck "$oldDesktopLink"
  ${If} $0 != 0
    !insertmacro HakLogShortcutSkip "$oldDesktopLink"
    StrCpy $oldDesktopLink "$TEMP\hak-desktop-shortcut-skipped.lnk"
  ${EndIf}
!macroend
