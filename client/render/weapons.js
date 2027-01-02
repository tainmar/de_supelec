// The weapons, those one holds and those of the others, and what they throw: only a match has some. This file and those it
// asks for are loaded with the first one (arm, in stage.js): a visitor of the campus never waits for them. Import them from
// here, never from a file that the campus needs.
export { ViewModel, PlayerModel, weaponMesh } from './models.js';
export { UtilityEffects, poseEquipment } from './utility.js';
export { loadStudio, hasStudio, studioFov, studioDropped, studioHeld } from './studio.js';
export { loadAssets, gunMesh } from './character.js';
export { addRim, setRimView } from './rim.js';
export { lightWeapon } from './view-light.js';
