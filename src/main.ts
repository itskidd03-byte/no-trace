// Latin font subsets only: the interface is English.
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import './style.css';
import { Game } from './game/game';
import { preloadGlbModels } from './game/glbModels';
import { preloadGlbVehicles } from './game/glbVehicles';
import { preloadCarLibrary } from './game/carLibrary';
import { installDealerCars } from './game/dealerCars';
import { initPwa, mountInstallButton } from './game/pwa';
import { mountUpdateButton } from './game/appUpdate';
import { installPlayerModel } from './game/playerModel';
import { installCombat } from './game/combatSystem';
import { installHomeLife } from './game/homeLife';
import { installStreetLife } from './game/streetLife';
import { installWalkerUnstick } from './game/walkerUnstick';
import { installPersonSystem } from './game/personSystem';
import { installPersonUi } from './game/personUi';
import { installCheatCodes } from './game/cheatCodes';
import { installCheatToggles } from './game/cheatToggles';
import { installCheatCerts } from './game/cheatCerts';
import { installMinimap } from './game/minimap';
import { installAimHold } from './game/aimHold';
import { installWardrobe } from './game/wardrobe';
import { installRoadRaids } from './game/roadRaids';
import { installBankAtm } from './game/bankAtm';
import { installBankRob } from './game/bankRob';
import { installRobbery } from './game/robbery';
import { installRobShops } from './game/robShops';
import { installRobDialogue } from './game/robDialogue';
import { installTablet } from './game/tablet';
import { installCameraSmooth } from './game/cameraSmooth';
import { installNewHouses } from './game/newHouses';
import { installAtmWithdraw } from './game/atmWithdraw';
import { installBusinessAtm } from './game/businessAtm';
import { installEstateMap } from './game/estateMap';
import { installNewStores } from './game/newStores';
import { installEastServices } from './game/eastServices';
import { installEastStreet } from './game/eastStreet';
import { installHomeExterior } from './game/homeExterior';
import { installDealerDisplay } from './game/dealerDisplay';
import { installClothingStores } from './game/clothingStores';
import { installAutoDealers } from './game/autoDealers';
import { installCarDrive } from './game/carDrive';
import { installCarStreet } from './game/carStreet';
import { installCarTestDrive } from './game/carTestDrive';
import { installCarTrunk } from './game/carTrunk';
import { installPropertyDeal } from './game/propertyDeal';
import { installHomeComputer } from './game/homeComputer';
import { installArmoryShops } from './game/armoryShops';
import { installStoreMap } from './game/storeMap';
import { installBizStaff } from './game/bizStaff';
import { installBizGm } from './game/bizGm';
import { installEastDistrict } from './game/eastDistrict';
import { installHomeLook } from './game/homeLook';
import { installBizLook } from './game/bizLook';

function hideBootScreen(): void {
  const boot = document.getElementById('boot-screen');
  if (!boot) return;
  boot.classList.add('done');
  window.setTimeout(() => boot.remove(), 500);
}

function showFatal(message: string): void {
  document.getElementById('boot-screen')?.remove();
  let el = document.getElementById('fatal-error');
  if (!el) {
    el = document.createElement('div');
    el.id = 'fatal-error';
    el.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:24px;background:#07090c;color:#e9e6dd;font:15px/1.6 Inter,system-ui,sans-serif;text-align:center;white-space:pre-wrap;';
    document.body.appendChild(el);
  }
  el.textContent = message;
}

async function boot(): Promise<void> {
  const container = document.getElementById('game-container');
  if (!container) { showFatal('NO TRACE could not start: the game container is missing.'); return; }
  try {
    // Load GLB models first; a failed load falls back to the built-in models.
    await Promise.all([preloadGlbModels(), preloadGlbVehicles(), preloadCarLibrary()]);
    const game = new Game(container);
    (window as any).__NO_TRACE__ = game;
    installPlayerModel(game);
    installCameraSmooth(game);
    installCombat(game);
    installHomeLife(game);
    installStreetLife(game);
    installWalkerUnstick(game);
    installPersonSystem(game);
    installPersonUi(game);
    installCheatCodes(game);
    installCheatToggles(game);
    installCheatCerts(game);
    installMinimap(game);
    installAimHold(game);
    installWardrobe(game);
    installRoadRaids(game);
    installBankAtm(game);
    installAtmWithdraw(game);
    installBusinessAtm(game);
    installEstateMap(game);
    installNewHouses(game);
    installNewStores(game);
    installClothingStores(game);
    installAutoDealers(game);
    installDealerCars(game);
    installArmoryShops(game);
    installStoreMap(game);
    installBizStaff(game);
    installBizGm(game);
    installEastDistrict(game);
    installEastServices(game);
    installEastStreet(game);
    installHomeLook(game);
    installHomeExterior(game);
    installBizLook(game);
    installDealerDisplay(game);
    installCarDrive(game);
    installCarStreet(game);
    installCarTestDrive(game);
    installCarTrunk(game);
    installBankRob(game);
    installRobbery(game);
    installRobShops(game);
    installRobDialogue(game);
    installTablet(game);
    installPropertyDeal(game);
    installHomeComputer(game);
    mountInstallButton();
    mountUpdateButton();
    hideBootScreen();
  } catch (err: any) {
    console.error(err);
    showFatal('NO TRACE could not start on this device.\n\n' + (err?.message || String(err)));
  }
}

initPwa();
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
