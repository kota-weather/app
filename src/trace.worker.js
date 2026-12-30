import { trace } from './trace.js';

onmessage = ({ data: { canvas, ...scene } }) => trace(canvas, scene);
