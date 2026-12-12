/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare module 'hls.js/dist/hls.light.min.js' {
  import type Hls from 'hls.js';
  export default Hls;
}
