import { useEffect, useState } from "react";
import { callable } from "@decky/api";
import { ButtonItem, DropdownItem, Field, PanelSectionRow, Router } from "@decky/ui";

type CurrentGame = { appid: string; name: string };
type EstimateBasis = "off" | "game" | "output";
type EstimatePolicy = {basis: EstimateBasis; multiplier: number};
type XeSSDiagnostic = {
  stage: "missing-environment" | "invalid-environment" | "missing-file" | "invalid-file" | "reading" | "waiting-entrypoint" | "unattributed" | "observed";
  calls?: number; last_ordinal?: number; original?: string; original_error?: number;
  relay?: string; relay_error?: number; swapchain_calls?: number; swapchain_result?: number;
  present_id_calls?: number; present_id_result?: number; enable_calls?: number; enable_result?: number;
  accepted?: number; rejected?: number; reason?: string; delta?: number; sdk_frames?: number;
  sdk_return?: number; sdk_interpolation?: number; sdk_enabled?: number; count_result?: number;
  requested_enabled?: number;
};
type ExternalSource = {provider: "mako" | "lsfg-vk" | "xess-sr" | "xess-fg"; label: string; status: "active" | "inactive" | "detected"; estimate_mode?: "fixed" | "adaptive" | "partitioned" | "disabled"; estimate_multiplier?: number; telemetry?: "queued"; ambiguous?: boolean; diagnostic?: XeSSDiagnostic};
type AdapterState = {
  state?: "ready" | "enabled" | "setup" | "update" | "unavailable" | "waiting" | "checking" | "unsupported" | "restore_only";
  appid?: string;
  name?: string;
  provider?: string;
  family?: "combined" | "split" | "upscaler";
  loaded?: boolean;
  pending?: "enable" | "disable" | null;
  message?: string;
};
type FrameGenResult = AdapterState & {
  external_sources?: ExternalSource[];
  estimate_policy?: EstimatePolicy;
  xess?: AdapterState;
};

const reportGame = callable<[string | null, string], {ok: boolean}>("report_current_framegen_game");
const getResult = callable<[], FrameGenResult>("get_current_framegen_result");
const checkGame = callable<[string | null, string], FrameGenResult>("check_current_framegen");
const applyChange = callable<[boolean, string], FrameGenResult>("change_current_framegen");
const cancelChange = callable<[], FrameGenResult>("cancel_current_framegen");
const checkXess = callable<[string], FrameGenResult>("check_current_xess_framegen");
const changeXess = callable<[boolean, string], FrameGenResult>("change_current_xess_framegen");
const cancelXess = callable<[], FrameGenResult>("cancel_current_xess_framegen");
const saveEstimate = callable<[string, EstimateBasis, number], FrameGenResult>("set_external_fg_estimate");

export function currentGame(): CurrentGame | undefined {
  try {
    const app = Router?.MainRunningApp;
    const id = Number(app?.appid ?? Router?.MainRunningAppID);
    if (!Number.isInteger(id) || id < -0x80000000 || id > 0xffffffff || !id) return;
    return {appid: String(id >>> 0), name: app?.display_name || ""};
  } catch {
    return undefined;
  }
}

/** The global lifecycle calls this while QAM is closed; the backend caches
 * the session and performs only bounded discovery on launches. */
export async function reportCurrentFramegenGame() {
  const game = currentGame();
  return reportGame(game?.appid ?? null, game?.name ?? "");
}

export function addOverlayCommand(options: string, command: string): string | undefined {
  const placeholder = "%command%";
  if (!command.endsWith(" " + placeholder)) return;
  const wrapper = command.slice(0, -placeholder.length).trimEnd();
  if (options.includes(wrapper + " ") || /(?:^|\s)~\/claw-metrics\s/.test(options)) return options;
  if (!options.trim()) return command;
  const index = options.indexOf(placeholder);
  if (index < 0 || options.indexOf(placeholder, index + placeholder.length) >= 0) return;
  const prefix = options.slice(0, index);
  const suffix = options.slice(index + placeholder.length);
  // Restrict insertion to one unquoted command placeholder. Keep complex
  // scripts intact and let the user use their existing Activation command.
  if ((prefix && !/\s$/.test(prefix)) || (suffix && !/^\s/.test(suffix))
      || /['"\\`$|;&<>#()\n\r]/.test(prefix)) return;
  return prefix + command + suffix;
}

async function ensureOverlayCommand(appid: string, command: string): Promise<boolean> {
  const id = Number(appid);
  const apps = window.SteamClient?.Apps;
  if (!apps || typeof apps.RegisterForAppDetails !== "function") return false;
  const shortcut = id >= 0x80000000;
  const read = async (expected?: string) => {
    let registration: ReturnType<typeof apps.RegisterForAppDetails> | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      return await new Promise<string | undefined>(resolve => {
        timeout = setTimeout(() => resolve(undefined), 2500);
        registration = apps.RegisterForAppDetails(id, details => {
          const options = shortcut ? details?.strShortcutLaunchOptions : details?.strLaunchOptions;
          if (typeof options === "string" && (expected === undefined || options === expected)) resolve(options);
        });
      });
    } catch {
      return undefined;
    } finally {
      clearTimeout(timeout);
      registration?.unregister();
    }
  };
  const options = await read();
  if (options === undefined) return false;
  const updated = addOverlayCommand(options, command);
  if (updated === undefined) return false;
  if (updated === options) return true;
  try {
    if (shortcut) apps.SetShortcutLaunchOptions(id, updated);
    else apps.SetAppLaunchOptions(id, updated);
    return (await read(updated)) === updated;
  } catch {
    return false;
  }
}

function statusText(result: FrameGenResult) {
  switch (result.state) {
    case "checking":
      return "Automatically checking the current game for AMD FidelityFX, XeSS and external frame generation.";
    case "restore_only":
      return "An earlier telemetry adapter is installed, but this library is not compatible with the new setup checks. Restore the original AMD DLL.";
    case "unsupported":
      return result.message || "FSR detected, but generated frame metrics are not compatible.";
    case "waiting":
      return result.pending === "disable"
        ? "Close the game to restore the original DLL automatically."
        : "Close the game. BetterOverlay will then apply the changes automatically.";
    case "enabled":
      return "Telemetry adapter installed. Launch the game and turn on FSR Frame Generation. Game FPS and Generated FPS appear only when real frame classifications arrive. Add those metrics in Layout Builder.";
    case "setup":
    case "ready":
    case "update":
      return (result.family === "combined"
        ? "Combined FSR DX12 API detected (FSR 3.1 family). "
        : "Compatible FSR DX12 Frame Generation API detected. ")
        + (result.loaded ? "DLL loaded by the current game. " : "DLL found in game files. ")
        + "Enable telemetry if the game supports FSR Frame Generation. Active generated frames are not yet verified.";
    case "unavailable":
      return result.message || "Compatibility check unavailable.";
    default:
      return "Start the game you want to check.";
  }
}


function xessStatusText(xess: AdapterState) {
  switch (xess.state) {
    case "ready":
    case "setup":
      return (xess.loaded ? "Compatible XeSS FG DLL loaded. " : "Compatible XeSS FG DLL found. ")
        + "Installing the optional observer replaces this verified DLL with a forwarding adapter and preserves the original for restoration. Only after the game closes.";
    case "update":
      return "Earlier verified XeSS observer installed. Update it before testing. The original Intel DLL remains preserved; changes apply only after the game closes.";
    case "enabled":
      return "Observer installed. Restart the game and turn on XeSS Frame Generation. The SDK provides queued Game, Generated and Output FPS counts, not display timings.";
    case "waiting":
      return xess.pending === "disable"
        ? "Close the game to restore the original Intel XeSS FG DLL."
        : "Close the game to install the optional XeSS FG observer. No files are changed while the game is running.";
    case "restore_only":
      return xess.message || "Earlier XeSS telemetry observer installed. Restore the original Intel DLL before continuing.";
    case "unsupported":
      return xess.message || "XeSS FG DLL version not verified. Files unchanged.";
    case "checking":
      return "Checking the game's XeSS FG library.";
    default:
      return xess.message || "XeSS FG compatibility not checked.";
  }
}

function diagnosticStateText(diagnostic: XeSSDiagnostic) {
  switch(diagnostic.stage) {
    case "missing-environment": return "Observer relay environment is missing. Launch the game with the BetterOverlay Steam launch option.";
    case "invalid-environment": return "Observer relay path was rejected. Check the BetterOverlay launch option.";
    case "missing-file": return "Diagnostic relay was not created. Update the observer and restart the game.";
    case "invalid-file": return "Diagnostic relay failed validation; no counts inferred.";
    case "reading": return "Reading observer activity; updates automatically.";
    case "unattributed": return "Observer diagnostic exists, but its process could not be verified. No counts inferred.";
    case "waiting-entrypoint": return "The relay exists, but no XeSS observer export has reported activity. Enable XeSS FG in the game and enter gameplay.";
    default: return `Original DLL: ${diagnostic.original} (${diagnostic.original_error}) · Relay: ${diagnostic.relay} (${diagnostic.relay_error}). Win32 status codes.`;
  }
}
const captureReasons: Record<string,string> = {
  waiting:"Waiting for SDK calls", "no-relay":"Relay not mapped", "ambiguous-contexts":"More than one swapchain context",
  "no-swapchain":"No observed swapchain", "wrong-context":"Unobserved context", "dxgi-count-failed":"DXGI counter failed",
  baseline:"Initial counter baseline", "no-new-present":"No new confirmed Present", "sdk-status-failed":"SDK status query failed",
  "count-mismatch":"SDK frames and DXGI counter disagree", "invalid-sdk-status":"SDK status rejected",
  accepted:"Confirmed queued group", "enable-reset":"Frame generation setting changed", destroyed:"Swapchain destroyed",
  "query-interface-failed":"Swapchain QueryInterface failed", "swapchain-failed":"SDK swapchain query failed",
};

function externalStatusText(source: ExternalSource) {
  if (source.provider === "xess-sr")
    return "Super Resolution library detected. This is upscaling, not frame generation; usage is unverified.";
  if (source.provider === "xess-fg") {
    if (source.ambiguous) return "Multiple XeSS FG processes detected. Counts and estimates are unavailable until only one game process remains.";
    if (source.telemetry === "queued")
      return source.status === "active"
        ? "SDK confirms generation. FPS rates are based on queued frames; individual displayed-frame times are unavailable."
        : source.status === "inactive"
          ? "SDK confirms frame generation is off. Generated FPS history is unavailable while it is off."
          : "SDK observer connected; waiting for verified generated counts.";
    return "XeSS FG library detected. Activation and separate counts are unverified until the optional observer reports. Nominal estimates require explicit opt-in.";
  }
  return source.status === "active"
    ? "Frame generation active. Separate generated FPS and graph measurements are not available for this provider yet."
    : source.status === "inactive"
      ? "Renderer running; frame generation is inactive."
      : "Vulkan layer detected. Activation and separate generated FPS/graph measurements are unverified.";
}

export function GeneratedFrames({ready, launchOption}: {ready: boolean; launchOption?: string}) {
  const [result, setResult] = useState<FrameGenResult>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!ready) return;
    let mounted = true;
    const refresh = async () => {
      try {
        const next = await getResult();
        if (mounted) setResult(next);
      } catch {
        if (mounted) setResult({state:"unavailable", message:"Could not read Frame Gen status."});
      }
    };
    void refresh();
    return () => { mounted = false; };
  }, [ready]);

  useEffect(() => {
    if (!ready || busy) return;
    let mounted = true;
    const timer = setTimeout(() => {
      void getResult().then(
        next => { if (mounted) setResult(next); },
        () => { if (mounted) setResult({state:"unavailable", message:"Could not read Frame Gen status. Reopen this card to refresh."}); },
      );
    }, result?.state === "waiting" || result?.xess?.state === "waiting" ? 1200 : 2400);
    return () => { mounted = false; clearTimeout(timer); };
  }, [ready, result, busy]);

  async function run(action: () => Promise<FrameGenResult>) {
    setBusy(true);
    setNotice("");
    try {
      setResult(await action());
    } catch {
      setNotice("BetterOverlay could not complete this action. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function change(enabled: boolean) {
    const id = result?.appid;
    if (!id) return;
    const running = currentGame();
    if (running && running.appid !== id) {
      setNotice("The current game changed. Check its compatibility first.");
      return;
    }
    void run(async () => {
      const next = await applyChange(enabled, id);
      if (enabled && launchOption && (next.state === "waiting" || next.state === "enabled")
          && !await ensureOverlayCommand(id, launchOption)) {
        setNotice("Check the game's Steam Launch Options for the BetterOverlay command shown in Activation.");
      }
      return next;
    });
  }

  const xess = result?.xess;
  const state = result?.state;
  const waiting = state === "waiting" || xess?.state === "waiting";
  const canEnable = state === "ready" || state === "setup" || state === "update";
  const canRestore = state === "enabled" || state === "setup" || state === "update" || state === "restore_only";
  const xessCanEnable = xess?.state === "ready" || xess?.state === "setup" || xess?.state === "update";
  const xessCanRestore = xess?.state === "enabled" || xess?.state === "setup" || xess?.state === "update" || xess?.state === "restore_only";

  const external = result?.external_sources ?? [];
  const externalFG = external.filter(source => source.provider !== "xess-sr");
  const possibleExternal = externalFG.filter(source => source.status !== "inactive");
  const overlapping = possibleExternal.length > 1 || (possibleExternal.length > 0 && state === "enabled");
  const estimate = result?.estimate_policy ?? {basis: "off" as EstimateBasis, multiplier: 2};
  const source = possibleExternal.length === 1 ? possibleExternal[0] : undefined;
  const knownFactor = source?.estimate_mode === "fixed" && (source.estimate_multiplier ?? 0) >= 2
    ? source.estimate_multiplier : undefined;
  const xeEstimate = source?.provider === "xess-fg";
  const hasQueued = externalFG.some(s => s.provider === "xess-fg" && s.telemetry === "queued");
  const sourceDiagnostic=externalFG.find(s=>s.provider==="xess-fg"&&!s.ambiguous)?.diagnostic;
  // A live, attributed observer can report before the compatibility scan
  // resolves. Show it independently of the install/restore button state.
  const xeDiagnostic=xessCanRestore || sourceDiagnostic?.stage==="observed" || sourceDiagnostic?.stage==="reading" || sourceDiagnostic?.stage==="unattributed"
    ? sourceDiagnostic : undefined;
  const multiplier = xeEstimate && estimate.multiplier > 4 ? 2 : estimate.multiplier;
  const canEstimate = !!source && (source.provider === "mako"
    ? source.status === "active" && knownFactor !== undefined
    : xeEstimate
      ? source.status === "detected" && source.telemetry !== "queued" && !source.ambiguous
      : source.estimate_mode !== "disabled");
  const changeEstimate = (basis: EstimateBasis, multiplier: number) => {
    if (result?.appid && currentGame()?.appid === result.appid)
      void run(() => saveEstimate(result.appid!, basis, multiplier));
  };

  function checkXeGame() {
    const game = currentGame();
    if (!game) {
      setNotice("Start the game you want to check.");
      return;
    }
    void run(async () => {
      // The backend associates both providers with the current game. Refresh
      // the general result first when this UI still holds a previous game.
      if (result?.appid !== game.appid)
        await checkGame(game.appid, game.name);
      return checkXess(game.appid);
    });
  }

  function changeXe(enabled: boolean) {
    const id = xess?.appid;
    if (!id || id !== result?.appid || waiting) return;
    const running = currentGame();
    if (running && running.appid !== id) {
      setNotice("The current game changed. Check its compatibility first.");
      return;
    }
    void run(async () => {
      const next = await changeXess(enabled, id);
      if (enabled && launchOption && (next.xess?.state === "waiting" || next.xess?.state === "enabled")
          && !await ensureOverlayCommand(id, launchOption)) {
        setNotice("Check the game's Steam Launch Options for the BetterOverlay command shown in Activation.");
      }
      return next;
    });
  }


  return <>
    <PanelSectionRow>
      <ButtonItem layout="below" disabled={!ready || busy || !result || waiting}
        onClick={() => {
          const game = currentGame();
          void run(() => checkGame(game?.appid ?? null, game?.name ?? ""));
        }}>
        Check current game compatibility
      </ButtonItem>
    </PanelSectionRow>
    <PanelSectionRow><Field label={result?.name || "Current game"} description={busy ? "Checking…" : statusText(result || {})}/></PanelSectionRow>
    {external.map(source => <PanelSectionRow key={source.provider + source.label}>
      <Field label={source.label} description={externalStatusText(source)}/>
    </PanelSectionRow>)}
    {overlapping && <PanelSectionRow><Field label="Multiple potential FG sources" description="More than one frame generation provider may be active. External frame counts are not merged with internal FSR; disable unused providers for clear measurements."/></PanelSectionRow>}
    {externalFG.length > 0 && <>
      {canEstimate
        ? <><PanelSectionRow><DropdownItem label="Estimate external FG" description="Advanced only. Select what the regular FPS counter measures. Derived FPS displays ~."
            selectedOption={estimate.basis} rgOptions={[
              {label:"Off",data:"off"},{label:"Counter = Game FPS",data:"game"},{label:"Counter = Output FPS",data:"output"}]}
            disabled={busy || !ready || waiting} onChange={option=>changeEstimate(option.data as EstimateBasis,multiplier)}/></PanelSectionRow>
          {estimate.basis !== "off" && <>
            {knownFactor
              ? <PanelSectionRow><Field label="Configured factor" description={knownFactor+"× · Nominal Fixed estimate; delivered frames may differ."}/></PanelSectionRow>
              : <PanelSectionRow><DropdownItem label="Fixed FG multiplier" description={xeEstimate?"Select the multiplier actually set in the game's XeSS FG options. Loaded does not guarantee frame generation.":"Choose the active LSFG profile factor. Loaded does not guarantee frame generation."}
                selectedOption={multiplier} rgOptions={(xeEstimate?[2,3,4]:[2,3,4,5,6,7,8]).map(n=>({label:n+"×",data:n}))}
                disabled={busy || !ready || waiting} onChange={option=>changeEstimate(estimate.basis,Number(option.data))}/></PanelSectionRow>}
            <PanelSectionRow><Field label="Estimate only" description="Keep internal FSR FG off. Assumes fixed, active generation; skipped frames make estimates inaccurate. Generated frametimes remain unavailable."/></PanelSectionRow>
          </>}
        </>
        : source?.ambiguous
          ? <PanelSectionRow><Field label="XeSS FG estimates unavailable" description="More than one XeSS process was detected."/></PanelSectionRow>
          : hasQueued
          ? <PanelSectionRow><Field label="XeSS SDK counts" description="Nominal estimates are not used when queued SDK telemetry is verified."/></PanelSectionRow>
          : <PanelSectionRow><Field label="External FG estimates unavailable" description="Use a single active Fixed provider. Adaptive, Partitioned or unverified MAKO factors are not estimated."/></PanelSectionRow>}
      {!canEstimate && estimate.basis !== "off" && <PanelSectionRow><ButtonItem disabled={busy || waiting} onClick={()=>changeEstimate("off",multiplier)}>Turn off estimates</ButtonItem></PanelSectionRow>}
    </>}
    {canEnable && <PanelSectionRow><ButtonItem layout="below" disabled={busy || !launchOption || !!waiting}
      onClick={() => change(true)}>Enable generated frame metrics</ButtonItem></PanelSectionRow>}
    {canRestore && <PanelSectionRow><ButtonItem layout="below" disabled={busy || !!waiting}
      onClick={() => change(false)}>Restore original AMD DLL</ButtonItem></PanelSectionRow>}
    {state === "waiting" && <PanelSectionRow><ButtonItem layout="below" disabled={busy}
      onClick={() => void run(cancelChange)}>Cancel pending change</ButtonItem></PanelSectionRow>}
    <PanelSectionRow><ButtonItem layout="below" disabled={!ready || busy || !!waiting}
      onClick={checkXeGame}>Check XeSS FG compatibility</ButtonItem></PanelSectionRow>
    {xess && <PanelSectionRow><Field label="XeSS FG observer" description={xessStatusText(xess)}/></PanelSectionRow>}
    {xeDiagnostic && <PanelSectionRow><Field label="XeSS observer diagnostics" description={diagnosticStateText(xeDiagnostic)}/></PanelSectionRow>}
    {xeDiagnostic?.stage==="observed" && <>
      <PanelSectionRow><Field label="SDK API activity" description={`Calls: ${xeDiagnostic.calls} · Swapchain: ${xeDiagnostic.swapchain_calls} (${xeDiagnostic.swapchain_result}) · Present ID: ${xeDiagnostic.present_id_calls} (${xeDiagnostic.present_id_result}) · Enable: ${xeDiagnostic.enable_calls} (${xeDiagnostic.enable_result}, requested ${xeDiagnostic.requested_enabled})`}/></PanelSectionRow>
      <PanelSectionRow><Field label="Queued group checks" description={`Accepted: ${xeDiagnostic.accepted} · Rejected: ${xeDiagnostic.rejected}. Latest: ${captureReasons[xeDiagnostic.reason??""]??"Unknown"}.`}/></PanelSectionRow>
      <PanelSectionRow><Field label="Latest SDK / DXGI status" description={`Counter delta: ${xeDiagnostic.delta} · SDK frames: ${xeDiagnostic.sdk_frames} · Enabled: ${xeDiagnostic.sdk_enabled} · SDK result: ${xeDiagnostic.sdk_return} · Interpolation: ${xeDiagnostic.sdk_interpolation} · DXGI result: ${xeDiagnostic.count_result}`}/></PanelSectionRow>
    </>}
    {xessCanEnable && <PanelSectionRow><ButtonItem layout="below" disabled={busy || !launchOption || !!waiting}
      onClick={()=>changeXe(true)}>{xess?.state==="update"?"Update XeSS FG telemetry observer":"Install XeSS FG telemetry observer"}</ButtonItem></PanelSectionRow>}
    {xessCanRestore && <PanelSectionRow><ButtonItem layout="below" disabled={busy || !!waiting}
      onClick={()=>changeXe(false)}>Restore original Intel XeSS FG DLL</ButtonItem></PanelSectionRow>}
    {xess?.state === "waiting" && <PanelSectionRow><ButtonItem layout="below" disabled={busy}
      onClick={()=>void run(cancelXess)}>Cancel pending XeSS change</ButtonItem></PanelSectionRow>}
    {notice && <PanelSectionRow><Field label="Generated Frames" description={notice}/></PanelSectionRow>}
  </>;
}
