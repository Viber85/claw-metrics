import { useEffect, useState } from "react";
import { callable } from "@decky/api";
import { ButtonItem, DropdownItem, Field, PanelSectionRow, Router } from "@decky/ui";

type CurrentGame = { appid: string; name: string };
type EstimateBasis = "off" | "game" | "output";
type EstimatePolicy = {basis: EstimateBasis; multiplier: number};
type ExternalSource = {provider: "mako" | "lsfg-vk"; label: string; status: "active" | "inactive" | "detected"; estimate_mode?: "fixed" | "adaptive" | "partitioned" | "disabled"; estimate_multiplier?: number};
type FrameGenResult = {
  state?: "ready" | "enabled" | "setup" | "update" | "unavailable" | "waiting" | "checking" | "unsupported" | "restore_only";
  appid?: string;
  name?: string;
  provider?: string;
  family?: "combined" | "split" | "upscaler";
  loaded?: boolean;
  pending?: "enable" | "disable" | null;
  message?: string;
  external_sources?: ExternalSource[];
  estimate_policy?: EstimatePolicy;
};

const reportGame = callable<[string | null, string], {ok: boolean}>("report_current_framegen_game");
const getResult = callable<[], FrameGenResult>("get_current_framegen_result");
const checkGame = callable<[string | null, string], FrameGenResult>("check_current_framegen");
const applyChange = callable<[boolean, string], FrameGenResult>("change_current_framegen");
const cancelChange = callable<[], FrameGenResult>("cancel_current_framegen");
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
      return "Automatically checking the current game for AMD FidelityFX and external frame generation.";
    case "restore_only":
      return "An earlier telemetry adapter is installed, but this library is not compatible with the new setup checks. Restore the original AMD DLL.";
    case "unsupported":
      return result.message || "FSR detected, but generated frame metrics are not compatible.";
    case "waiting":
      return result.pending === "disable"
        ? "Close the game to restore the original DLL automatically."
        : "Close the game. Claw Metrics will then apply the changes automatically.";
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
    }, result?.state === "waiting" ? 1200 : 2400);
    return () => { mounted = false; clearTimeout(timer); };
  }, [ready, result, busy]);

  async function run(action: () => Promise<FrameGenResult>) {
    setBusy(true);
    setNotice("");
    try {
      setResult(await action());
    } catch {
      setNotice("Claw Metrics could not complete this action. Try again.");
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
        setNotice("Check the game's Steam Launch Options for the Claw Metrics command shown in Activation.");
      }
      return next;
    });
  }

  const state = result?.state;
  const canEnable = state === "ready" || state === "setup" || state === "update";
  const canRestore = state === "enabled" || state === "setup" || state === "update" || state === "restore_only";
  const external = result?.external_sources ?? [];
  const possibleExternal = external.filter(source => source.status !== "inactive");
  const overlapping = possibleExternal.length > 1 || (possibleExternal.length > 0 && state === "enabled");
  const estimate = result?.estimate_policy ?? {basis: "off" as EstimateBasis, multiplier: 2};
  const source = possibleExternal.length === 1 ? possibleExternal[0] : undefined;
  const knownFactor = source?.estimate_mode === "fixed" && (source.estimate_multiplier ?? 0) >= 2
    ? source.estimate_multiplier : undefined;
  const canEstimate = !!source && (source.provider === "mako"
    ? source.status === "active" && knownFactor !== undefined
    : source.estimate_mode !== "disabled");
  const changeEstimate = (basis: EstimateBasis, multiplier: number) => {
    if (result?.appid && currentGame()?.appid === result.appid)
      void run(() => saveEstimate(result.appid!, basis, multiplier));
  };


  return <>
    <PanelSectionRow>
      <ButtonItem layout="below" disabled={!ready || busy || !result || state === "waiting"}
        onClick={() => {
          const game = currentGame();
          void run(() => checkGame(game?.appid ?? null, game?.name ?? ""));
        }}>
        Check current game compatibility
      </ButtonItem>
    </PanelSectionRow>
    <PanelSectionRow><Field label={result?.name || "Current game"} description={busy ? "Checking…" : statusText(result || {})}/></PanelSectionRow>
    {external.map(source => <PanelSectionRow key={source.provider + source.label}>
      <Field label={source.label} description={source.status === "active"
        ? "Frame generation active. Separate generated FPS and graph measurements are not available for this provider yet."
        : source.status === "inactive"
          ? "Renderer running; frame generation is inactive."
          : "Vulkan layer detected. Activation and separate generated FPS/graph measurements are unverified."}/>
    </PanelSectionRow>)}
    {overlapping && <PanelSectionRow><Field label="Multiple potential FG sources" description="More than one frame generation provider may be active. External frame counts are not merged with internal FSR; disable unused providers for clear measurements."/></PanelSectionRow>}
    {external.length > 0 && <>
      {canEstimate
        ? <><PanelSectionRow><DropdownItem label="Estimate external FG" description="Advanced only. Select what the regular FPS counter measures. Derived FPS displays ~."
            selectedOption={estimate.basis} rgOptions={[
              {label:"Off",data:"off"},{label:"Counter = Game FPS",data:"game"},{label:"Counter = Output FPS",data:"output"}]}
            disabled={busy || !ready} onChange={option=>changeEstimate(option.data as EstimateBasis,estimate.multiplier)}/></PanelSectionRow>
          {estimate.basis !== "off" && <>
            {knownFactor
              ? <PanelSectionRow><Field label="Configured factor" description={knownFactor+"× · Nominal Fixed estimate; delivered frames may differ."}/></PanelSectionRow>
              : <PanelSectionRow><DropdownItem label="Fixed FG multiplier" description="Choose the active LSFG profile factor. Loaded does not guarantee frame generation."
                selectedOption={estimate.multiplier} rgOptions={[2,3,4,5,6,7,8].map(n=>({label:n+"×",data:n}))}
                disabled={busy || !ready} onChange={option=>changeEstimate(estimate.basis,Number(option.data))}/></PanelSectionRow>}
            <PanelSectionRow><Field label="Estimate only" description="Keep internal FSR FG off. Assumes fixed, active generation; skipped frames make estimates inaccurate. Generated frametimes remain unavailable."/></PanelSectionRow>
          </>}
        </>
        : <PanelSectionRow><Field label="External FG estimates unavailable" description="Use a single active Fixed provider. Adaptive, Partitioned or unverified MAKO factors are not estimated."/></PanelSectionRow>}
      {!canEstimate && estimate.basis !== "off" && <PanelSectionRow><ButtonItem disabled={busy} onClick={()=>changeEstimate("off",estimate.multiplier)}>Turn off estimates</ButtonItem></PanelSectionRow>}
    </>}
    {canEnable && <PanelSectionRow><ButtonItem layout="below" disabled={busy || !launchOption}
      onClick={() => change(true)}>Enable generated frame metrics</ButtonItem></PanelSectionRow>}
    {canRestore && <PanelSectionRow><ButtonItem layout="below" disabled={busy}
      onClick={() => change(false)}>Restore original AMD DLL</ButtonItem></PanelSectionRow>}
    {state === "waiting" && <PanelSectionRow><ButtonItem layout="below" disabled={busy}
      onClick={() => void run(cancelChange)}>Cancel pending change</ButtonItem></PanelSectionRow>}
    {notice && <PanelSectionRow><Field label="Generated Frames" description={notice}/></PanelSectionRow>}
  </>;
}
