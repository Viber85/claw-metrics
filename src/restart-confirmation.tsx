import {callable} from "@decky/api";
import {ConfirmModal, showModal} from "@decky/ui";

type RestartOffer = {pending: boolean; version: string; install_id: string};
const getOffer = callable<[], RestartOffer>("get_restart_offer");
const acknowledge = callable<[string], {acknowledged:boolean}>("acknowledge_restart_offer");
type DeckyLoader = {
  callable?: (route:string) => (...args:unknown[]) => Promise<unknown>;
  addEventListener?: (name:string, listener:(...args:unknown[])=>void)=>void;
  removeEventListener?: (name:string, listener:(...args:unknown[])=>void)=>void;
};
type Modal = ReturnType<typeof showModal>;

function bounded<T>(request:Promise<T>, duration=10000):Promise<T> {
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error("Decky did not respond.")),duration);
    request.then(value=>{clearTimeout(timer);resolve(value)},error=>{clearTimeout(timer);reject(error)});
  });
}

/**
 * Run after the new plugin's frontend loads, not in the old updater UI.
 * That covers Decky Store/direct ZIP installs, in-plugin updates, and delayed
 * imports after a restart. The marker is persistent and specific to the
 * installed package, so ordinary QAM/Steam/Decky reloads do not nag again.
 */
export function installRestartConfirmation():()=>void {
  const loader=(window as Window & {DeckyBackend?:DeckyLoader}).DeckyBackend;
  let stopped=false, checking=false, done=false, retries=0;
  let timer:ReturnType<typeof setTimeout>|undefined, modal:Modal|undefined;
  const clear=()=>{if(timer!==undefined){clearTimeout(timer);timer=undefined}};
  const schedule=(delay:number)=>{
    if(stopped||done||modal)return;
    clear();
    timer=setTimeout(()=>{timer=undefined;void probe()},delay);
  };
  const errorDialog=(description:string)=>{
    if(stopped)return;
    try {
      let handle:Modal;
      handle=showModal(<ConfirmModal strTitle="Restart Decky Loader"
        strOKButtonText="OK" bAlertDialog onOK={()=>handle.Close()} onCancel={()=>handle.Close()}>
        <p>{description}</p>
      </ConfirmModal>,undefined,{bNeverPopOut:true});
      modal=handle;
    } catch { /* Leave Decky's normal settings available. */ }
  };
  const open=(offer:RestartOffer)=>{
    let chosen=false;
    const finish=async(restart:boolean)=>{
      if(stopped||chosen)return;
      chosen=true; done=true;
      const active=modal;modal=undefined;
      active?.Close();
      try {
        const result=await bounded(acknowledge(offer.install_id));
        if(!result?.acknowledged)throw new Error("Installation changed.");
      } catch {
        errorDialog("Could not save your decision. Restart Decky Loader manually from Decky Settings if needed.");
        return;
      }
      if(!restart||stopped)return;
      try {
        // Standard Decky updater route, also used by Decky's own restart.
        // Backend is responsible for permissions and service naming.
        // The socket may close because the service actually restarted.
        const restartLoader=loader?.callable?.("updater/do_restart");
        if(typeof restartLoader!=="function")throw new Error("Restart API unavailable.");
        await restartLoader();
      } catch {
        if(!stopped)errorDialog("The restart was not confirmed. If Decky is still running, restart Decky Loader from Decky Settings.");
      }
    };
    modal=showModal(<ConfirmModal strTitle={"BetterOverlay "+offer.version+" installed"}
      strOKButtonText="Restart Decky" strCancelButtonText="Later"
      onOK={()=>{void finish(true)}} onCancel={()=>{void finish(false)}}>
      <div style={{fontSize:14,lineHeight:1.5,overflowWrap:"anywhere"}}>
        Restart Decky Loader to refresh its plugin interface and backend?
        <p style={{margin:"12px 0 0"}}>
          All Decky plugins will briefly reload. Your saved settings stay intact.
          This will not reboot your device or restart your game.
        </p>
        <p style={{margin:"8px 0 0"}}>
          If you are playing, restart the game separately to load updates to the native renderer.
        </p>
      </div>
    </ConfirmModal>,undefined,{bNeverPopOut:true,fnOnClose:()=>{
      // Back/close or background dismissal counts as Later, never Restart.
      if(!stopped&&!chosen){modal=undefined;void finish(false)}
    }});
  };
  async function probe(){
    if(stopped||checking||done||modal)return;
    checking=true;
    try {
      const offer=await bounded(getOffer());
      if(stopped||done||modal)return;
      // getOffer verifies the real installed package rather than a frontend
      // constant or merely receiving an installation request.
      if(offer?.pending===false){done=true;clear();return}
      if(offer?.pending!==true||typeof offer.version!=="string"||
        !/^[0-9A-Za-z][0-9A-Za-z.+-]{0,63}$/.test(offer.version)||
        typeof offer.install_id!=="string"||!/^([0-9a-f]{64})$/.test(offer.install_id))
        throw new Error("Invalid install identity");
      // A download can begin while this RPC is in flight. Its progress
      // event schedules another probe rather than opening over its modal.
      if(timer!==undefined)return;
      open(offer);
    } catch {
      if(!stopped&&!done&&retries++<5&&timer===undefined)schedule(3000);
    } finally {checking=false}
  }
  // Decky emits this event after actual install/import finishes. Delay just
  // long enough for the native confirmation dialog to close. Progress events
  // defer the prompt during multiple-plugin installs.
  const onProgress=()=>schedule(4000);
  const onFinished=()=>schedule(1800);
  try{loader?.addEventListener?.("loader/plugin_download_info",onProgress);
      loader?.addEventListener?.("loader/plugin_download_finish",onFinished)}catch{}
  schedule(5000);
  return ()=>{
    stopped=true;clear();
    try{loader?.removeEventListener?.("loader/plugin_download_info",onProgress);
        loader?.removeEventListener?.("loader/plugin_download_finish",onFinished)}catch{}
    modal?.Close();modal=undefined;
  };
}
