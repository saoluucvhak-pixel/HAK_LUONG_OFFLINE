"use strict";

const fs = require("node:fs/promises");
const { createReadStream } = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const builder = require("electron-builder");
const { NsisTarget } = require("app-builder-lib/out/targets/nsis/NsisTarget");
const { nsisTemplatesDir } = require("app-builder-lib/out/targets/nsis/nsisUtil");

// The generated/signed uninstaller and wizard remain electron-builder's. The
// installation section alone is changed. Refuse template drift before building.
const sectionDigest = "74c4dbb4163cdd90ca4850b75d304e916235c882d6af7b5cdad63bffbc977072";
const installerDigest = "8811964416d122612c3e7601728af5d3f998d677918df829a4e8b4c739c8b9f8";
const digest = value => createHash("sha256").update(value).digest("hex");

function replaceOnce(text, before, after) {
  if (text.split(before).length !== 2) throw new Error("Unexpected electron-builder NSIS template");
  return text.replace(before, () => after);
}

async function makeManifest(root) {
  const files = Object.create(null);
  async function add(dir, relative) {
    for (const name of (await fs.readdir(dir)).sort()) {
      const target = path.join(dir, name);
      const key = relative ? relative + "/" + name : name;
      if (key === "hak-payload.json") continue;
      const status = await fs.lstat(target);
      if (status.isDirectory()) {
        await add(target, key);
      } else if (status.isFile()) {
        const hash = createHash("sha256");
        for await (const chunk of createReadStream(target)) hash.update(chunk);
        files[key] = hash.digest("hex");
      } else {
        throw new Error("Unsupported payload member: " + key);
      }
    }
  }
  await add(root, "");
  const manifest = JSON.stringify({ version: 1, files });
  await fs.writeFile(path.join(root, "hak-payload.json"), manifest);
  return digest(manifest);
}

async function main(args) {
  const outputOption = args.find(arg => arg.startsWith("--output-dir="));
  if (args.some(arg => arg !== outputOption)) throw new Error("Use only the optional --output-dir=<dir> argument");
  const sectionPath = path.join(nsisTemplatesDir, "installSection.nsh");
  const installerPath = path.join(nsisTemplatesDir, "installer.nsi");
  const [section, installer] = await Promise.all([fs.readFile(sectionPath, "utf8"), fs.readFile(installerPath, "utf8")]);
  if (digest(section) !== sectionDigest || digest(installer) !== installerDigest) {
    throw new Error("Pinned electron-builder installer template changed. Review the transaction integration first.");
  }
  const start = section.indexOf("!insertmacro uninstallOldVersion SHELL_CONTEXT");
  const end = section.indexOf("!insertmacro registryAddInstallInfo", start);
  if (start < 0 || end < 0) throw new Error("Could not locate electron-builder NSIS install block");
  let installSection = section.slice(0, start) + [
    "!insertmacro HakStagePayload",
    "ClearErrors",
    ""
  ].join("\n") + section.slice(end);
  installSection = replaceOnce(installSection, "!insertmacro registryAddInstallInfo", [
    "!insertmacro registryAddInstallInfo",
    "IfErrors hakMetadataFailed"
  ].join("\n"));
  installSection = replaceOnce(installSection, "!insertmacro addDesktopLink $keepShortcuts", [
    "!insertmacro addDesktopLink $keepShortcuts",
    "IfErrors hakMetadataFailed",
    "!insertmacro HakCommitPayload",
    "Goto hakMetadataReady",
    "hakMetadataFailed:",
    "  !insertmacro HakFailPayload",
    "hakMetadataReady:"
  ].join("\n"));

  const makePackage = NsisTarget.prototype.buildAppPackage;
  const makeInstaller = NsisTarget.prototype.computeScriptAndSignUninstaller;
  NsisTarget.prototype.buildAppPackage = async function (root, arch, elevate, fileNameSuffix) {
    // NSIS normally injects this binary after archiving. Include the signed
    // bytes in the payload manifest by staging it before the archive is built.
    const elevateSource = elevate && await elevate.resolve(this);
    if (elevateSource) {
      const target = path.join(root, "resources", "elevate.exe");
      await fs.copyFile(elevateSource, target);
      const { signAndEditExecutable, signExecutable } = this.packager.platformSpecificBuildOptions;
      if (signAndEditExecutable !== false && signExecutable !== false) await this.packager.signIf(target);
    }
    this.hakPayloadSha256 = await makeManifest(root);
    return makePackage.call(this, root, arch, null, fileNameSuffix);
  };
  NsisTarget.prototype.computeScriptAndSignUninstaller = async function (...options) {
    const result = await makeInstaller.apply(this, options);
    if (result.isCustomScript || result.script !== installer || !this.hakPayloadSha256) {
      throw new Error("Windows setup requires the pinned x64 installer and manifest");
    }
    const uninstaller = options[0].UNINSTALLER_OUT_FILE;
    const uninstallerHash = digest(await fs.readFile(uninstaller));
    result.script = '!define HAK_PAYLOAD_SHA256 "' + this.hakPayloadSha256 + '"\n'
      + '!define HAK_UNINSTALLER_SHA256 "' + uninstallerHash + '"\n'
      + replaceOnce(
        replaceOnce(result.script, '!include "installUtil.nsh"', "Var /GLOBAL isTryToKeepShortcuts\n"
          + "!macro setIsTryToKeepShortcuts\n"
          + '  StrCpy $isTryToKeepShortcuts "true"\n'
          + "  !ifdef allowToChangeInstallationDirectory\n"
          + "    ${ifNot} ${isUpdated}\n"
          + '      StrCpy $isTryToKeepShortcuts "false"\n'
          + "    ${endIf}\n"
          + "  !endif\n!macroend\n"),
        '!include "installSection.nsh"', installSection
      );
    return result;
  };
  const config = outputOption ? { directories: { output: outputOption.slice("--output-dir=".length) } } : {};
  await builder.build({ targets: builder.Platform.WINDOWS.createTarget("nsis", builder.Arch.x64), config });
}

if (require.main === module) main(process.argv.slice(2)).catch(error => {
  console.error(error);
  process.exitCode = 1;
});

module.exports = { makeManifest };
