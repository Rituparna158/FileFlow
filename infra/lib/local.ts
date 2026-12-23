/** Addresses of the local emulator. They must match infra/local/docker-compose.yml. */
export const LOCAL = {
  /** How containers inside Docker reach the emulator */
  endpointFromContainers: 'http://aws:4566',
  /** How the browser reaches it, for upload and download links */
  endpointFromBrowser: 'http://localhost:4566',
  /** The dashboard started by `npm run dev` or Docker Compose */
  webOrigin: 'http://localhost:5173',
  /** The load balancer's port 80, published by Docker Compose */
  loadBalancerUrl: 'http://localhost:4580',
  /** Where Docker pushes and pulls images, with the path style set in Compose */
  registry: 'localhost:4566',
  /** The emulator's name on the Docker network, allowed as a CloudFront origin in Compose */
  emulatorHost: 'aws',
  /** Browsers reach a distribution at `<id>.cloudfront.localhost:4566` */
  cloudFrontSuffix: 'cloudfront.localhost:4566',
  /** Upload origin for any local distribution, since browsers send the id in lower case */
  cloudFrontOrigins: 'http://*.cloudfront.localhost:4566',
};
