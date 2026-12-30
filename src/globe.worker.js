import { createGlobe } from './globeScene.js';

let globe;
onmessage = ({ data }) => {
  if (data.enter) globe?.enter();
  else globe = createGlobe(data.canvas, data);
};
