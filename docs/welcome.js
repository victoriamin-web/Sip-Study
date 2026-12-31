import { fitStage } from './fit.js';
import { startLights } from './lights.js';

const $ = id => document.getElementById(id);
fitStage($('stage'));
startLights($('lights'), $('stage'));
