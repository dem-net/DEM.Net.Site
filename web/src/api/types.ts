import type { ViewerSettings } from './viewerSettings'

export interface Attribution {
  subject: string
  text: string
  url: string
  acknowledgement?: string
}

export interface Dataset {
  name: string
  description: string
  publicUrl: string
  resolutionMeters: number
  attribution: Attribution
  isListed: boolean
  extentInfo?: string
  /** Adaptive resolution (zoom chosen per area): models take a mesh quality. */
  isMapterhorn?: boolean
}

export interface ImageryProvider {
  name: string
  /** Missing when a provider is configured without one. */
  attribution?: Attribution
  maxZoom: number
  privateUseOnly: boolean
}

export interface GeoPoint {
  latitude: number
  longitude: number
  elevation: number
  distanceFromOriginMeters?: number
}

export interface LineMetrics {
  minElevation: number
  maxElevation: number
  distance: number
  numPoints: number
  climb: number
  descent: number
  hasVoids: boolean
}

export interface ElevationResponse {
  message: string
  geoPoints: GeoPoint[]
  dataSet: Dataset
  metrics?: LineMetrics
}

export interface AssetInfo {
  requestId: string
  modelFile: string
  modelFileSizeMB: number
  minElevation: number
  maxElevation: number
  attributions: Attribution[]
}

/** BBox in lon/lat degrees. */
export interface BBox {
  west: number
  south: number
  east: number
  north: number
}

export type ModelFormat = 'glTF' | 'STL'

/** Resolution of adaptive datasets (Mapterhorn), the API's meshQuality: 1 Low, 2 Medium, 3 High, 4 Best (highest available). */
export type MeshQuality = 1 | 2 | 3 | 4
export const MESH_QUALITIES: readonly MeshQuality[] = [1, 2, 3, 4]

export interface ModelOptions {
  dataset: string
  format: ModelFormat
  textured: boolean
  imageryProvider: string
  textureQuality: 1 | 2 | 3
  zFactor: number
  /** Percentage of mesh triangles to keep, 10–100 (sent as meshReduceFactor = meshDetail / 100). */
  meshDetail: number
  /** Resolution of adaptive datasets (Mapterhorn); the other datasets ignore it. */
  meshQuality: MeshQuality
  /** 3D scale bar and north arrow next to the terrain (glTF only; the API's default is true). */
  adornments: boolean
  /** Walls and a bottom under the terrain, in a solid color (glTF only; STL models are always boxed). */
  boxed: boolean
  /** Monument silhouettes on the box walls at the model's scale, as a height reference (boxed glTF only). */
  boxMonuments: boolean
  /** Where the area goes below 0 m: a translucent sea surface at 0 m, with water walls when boxed (glTF and bathymetry datasets only, see `hasBathymetry()`; the API's default is false). */
  water: boolean
  /** True proportions: X and Y at true metres at the model center instead of Web Mercator (the API's default is true). */
  trueScale: boolean
}

/** Server-side size estimate (`onlyEstimateSize=true`). Approximate: actual files can differ by 2–3×. */
export interface SizeEstimate {
  /** Estimate for the requested mesh detail. */
  sizeMB: number
  /** Estimate at full detail (meshDetail 100%). */
  fullDetailMB: number
  maxMB: number
  /** False when the server would refuse to generate this model. */
  allowed: boolean
  /** Server explanation when refused for another reason than the size (e.g. too many OSM tiles). */
  message?: string
  /** Adaptive datasets (Mapterhorn): the estimate at each resolution, for the requested mesh detail. */
  qualities?: QualityEstimate[]
}

export interface QualityEstimate {
  quality: MeshQuality
  /** Ground distance between elevation samples at the centre of the area. */
  resolutionMeters: number
  sizeMB: number
  allowed: boolean
}

export interface OsmOptions {
  osmBuildings: boolean
  useOsmBuildingsColor: boolean
  buildingsColor: string
  osmHighways: boolean
  osmOnly: boolean
}

/** Model result with every file URL made absolute. */
export interface ModelResult {
  id: string
  format: ModelFormat
  modelUrl: string
  sizeMB: number
  minElevation: number
  maxElevation: number
  /** OBJ export (ZIP: .obj + .mtl + texture), converted server-side from the generated glTF. */
  objUrl: string | null
  attributions: Attribution[]
}

/** Images of the textures endpoint (`/api/texture/bbox/…`). */
export type TextureKind = 'texture' | 'normalmap' | 'heightmap'

export const TEXTURE_KINDS: readonly TextureKind[] = ['texture', 'normalmap', 'heightmap']

export interface TextureOptions {
  /** Elevation dataset, for the normal map and height map. */
  dataset: string
  /** Imagery, for the texture. */
  imageryProvider: string
  textureQuality: 1 | 2 | 3
}

/** A generated image with its georeferencing files (always present). */
export interface TextureFile {
  kind: TextureKind
  imageUrl: string
  worldFileUrl: string
  prjUrl: string
  /** EPSG code of the world file. */
  srid: number
  width: number
  height: number
  sizeMB: number
}

export interface TextureSetResult {
  id: string
  files: TextureFile[]
  /** Every image, its georeferencing files and metadata.json. */
  zipUrl: string
  minElevation: number | null
  maxElevation: number | null
  attributions: Attribution[]
}

export interface TextureEstimate {
  kind: TextureKind
  width: number
  height: number
  sizeMB: number
  allowed: boolean
}

/** What the Sketchfab publish form is prefilled from, captured when the model is generated. */
export interface PublishContext {
  /** Centre of the area, for the model name (place lookup). */
  lon: number
  lat: number
  /** Where to generate the model again (or the page that made it), for the description. */
  link: string
  linkLabel: string
}

export interface SketchfabExportRequest {
  userToken: string
  modelId: string
  modelName: string
  description: string
  tags: string[]
  isInspectable: boolean
  isPublished: boolean
  isPrivate: boolean
  password: string
  clientConnectionId?: string | null
}

/** What a generation produced: terrain (Map to 3D), osm (Map to 3D with OpenStreetMap), gpx, textures. */
export type GenerationKind = 'terrain' | 'osm' | 'gpx' | 'textures'
export const GENERATION_KINDS: readonly GenerationKind[] = ['terrain', 'osm', 'gpx', 'textures']

/** One successful model or texture generation, from the public statistics. */
export interface Generation {
  /** Id for GET /api/stats/generations/details; null with an older API. */
  id: number | null
  dataset: string
  kind: GenerationKind
  /** glTF or STL for models; the generated images (e.g. "texture,heightmap") for textures. */
  format: string
  /** Null when unknown. */
  sizeBytes: number | null
  /** yyyy-mm-dd (UTC) */
  date: string
  /** Null when unknown (GPX models recorded before the statistics database). */
  bbox: BBox | null
  /** "Verbier, Switzerland"; null for generations recorded before place names (or still being looked up). */
  place: string | null
}

export interface GenerationStats {
  updatedAt: string
  generations: Generation[]
}

/** Options and model of one generation (GET /api/stats/generations/details). */
export interface GenerationDetail {
  id: number
  /** Request options as sent to the API (allowlisted parameters, string values, not validated). */
  options: Record<string, string>
  /** Absolute model URL while the file is kept (never for GPX models); null otherwise. */
  modelUrl: string | null
}

/** A model submitted to the gallery (POST /api/gallery). Everything else comes from the generation, on the server. */
export interface GallerySubmission {
  /** Request id of the generated glTF model (`ModelResult.id`). */
  modelId: string
  title: string
  description: string
  pseudonym: string
  /** WebP, JPEG or PNG; the API re-encodes it to WebP. */
  poster: Blob
  /** One turn of the model, MP4 (H.264); null when the browser can't encode video. */
  clip: Blob | null
  /** Lighting of the 3D preview when it was captured; the gallery shows the model with it. */
  viewer: ViewerSettings | null
}

export interface GalleryReceipt {
  id: string
  /** Secret delete token, returned only once. */
  token: string
  /** "pending" until the site owner approves the model. */
  status: string
}

export type GalleryKind = 'terrain' | 'osm' | 'gpx'

/** A gallery model (GET /api/gallery). Texts come from anonymous visitors: always shown as text, never as HTML. */
export interface GalleryItem {
  id: string
  /** pending, published or rejected */
  status: string
  title: string
  description: string | null
  pseudonym: string | null
  /** "Place, Country"; null when unknown. */
  place: string | null
  kind: GalleryKind
  dataset: string
  imagery: string | null
  /** Generation options, as in the statistics, to generate the same model again. */
  options: Record<string, string>
  bbox: BBox | null
  attributions: Attribution[]
  modelBytes: number
  /** ISO dates */
  createdAt: string
  publishedAt: string | null
  /** Absolute URLs (public items), or API paths for the admin/ equivalents. */
  posterUrl: string
  clipUrl: string | null
  modelUrl: string
  /** The publisher's 3D preview lighting; null when none was saved (the viewer's defaults). */
  viewer: ViewerSettings | null
}

export interface GalleryPage {
  items: GalleryItem[]
  /** Cursor of the next page; null on the last one. */
  next: string | null
}

export interface GalleryAdminSession {
  session: string
  expiresAt: string
}

/** Where the panorama is seen from and where it looks (api/panorama). */
export interface PanoramaView {
  lat: number
  lon: number
  /** Image centre, degrees clockwise from north [0, 360). */
  azimuth: number
  /** Horizontal field of view, degrees (10–360). */
  fov: number
  /** How far to look, km (5–200). */
  distanceKm: number
  /** Eye height above the ground, m (0–500). */
  height: number
}

export interface PanoramaOptions {
  /** Colour the terrain with imagery instead of the shaded relief. */
  textured: boolean
  imageryProvider: string
  textureQuality: 1 | 2 | 3
  /** Twice the resolution, sharper imagery near the viewpoint; slower. */
  highQuality: boolean
  /** Ridge lines: how dark, 0 (none) to 1. */
  ridgeStrength: number
  /** Ridge lines: 0 to 1, higher also outlines the spurs in front of their own slopes. */
  ridgeSensitivity: number
  /** Down to the lowest terrain in sight (a valley below the viewpoint); false for a compact strip. */
  fullExtent: boolean
  /** Draw the 3D buildings near the viewpoint. */
  buildings: boolean
  /** How far buildings are drawn, km (0.5–15). */
  buildingsKm: number
  /** The sea floor (GEBCO): no imagery, buildings, summits nor towns; the height is above the sea floor. */
  seaFloor: boolean
  /** Sea floor only: vertical exaggeration (1–20). */
  zFactor: number
  /** Sea floor only: opacity of the sea plane at 0 m, 0 (none) to 1. */
  seaOpacity: number
}

export interface PanoramaPeak {
  name: string
  elevation: number
  latitude: number
  longitude: number
  /** Meters from the viewpoint. */
  distance: number
  azimuth: number
  /** Summit position in the image, pixels. */
  x: number
  y: number
  /** False when nearer terrain hides the summit. */
  visible: boolean
}

/** A city or town in the panorama frame (OpenStreetMap place=city|town). */
export interface PanoramaPlace {
  name: string
  kind: 'city' | 'town'
  population: number | null
  /** Ground elevation at the place, m. */
  elevation: number
  latitude: number
  longitude: number
  /** Meters from the viewpoint. */
  distance: number
  azimuth: number
  /** Position in the image, pixels. */
  x: number
  y: number
  /** False when nearer terrain hides the place. */
  visible: boolean
}

export interface PanoramaResult {
  /** Data URL (JPEG). */
  image: string
  width: number
  height: number
  projection: { azimuthStart: number; degreesPerPixel: number; angleTop: number }
  observer: { latitude: number; longitude: number; groundElevation: number; eyeElevation: number }
  /** Per column: skyline elevation angle (degrees) and distance (m), null where there is no terrain. */
  skylineAngles: (number | null)[]
  skylineDistances: (number | null)[]
  peaks: PanoramaPeak[]
  /** Cities and towns, largest first (empty from an API without them). */
  places: PanoramaPlace[]
  peaksAvailable: boolean
  /** False when the server has no building data (absent from older APIs). */
  buildingsAvailable?: boolean
  /** Buildings drawn (absent from older APIs). */
  buildings?: number
  draft: boolean
  /** Twice the resolution: image pixels per pixel of a standard render are 2 (absent from older APIs). */
  highQuality?: boolean
  attributions: Attribution[]
}

// ---------- Accounts (api/account) ----------

/** A site session: sent as `Authorization: Bearer <session>`. */
export interface AccountSession {
  session: string
  /** ISO date-time */
  expiresAt: string
}

/** One monthly quota: `limit` and `remaining` are null without a quota. */
export interface Quota {
  used: number
  limit: number | null
  remaining: number | null
}

export interface AccountUsage {
  /** First day of next month, 00:00 UTC (ISO). */
  resetsAt: string
  /** point, line, points and intervisibility calls */
  elevation: Quota
  /** Model, texture and panorama generations */
  generation: Quota
}

export interface AccountPlan {
  id: string
  name: string
  monthlyElevation: number | null
  monthlyGeneration: number | null
  /** The anonymous per-second limits, multiplied by this. */
  rateMultiplier: number
  /** The plan's limits on the metered endpoints, multiplier applied (empty from an older API). */
  rateLimits: RateLimit[]
  /** The throttle on model and texture generations; null from an older API. */
  generationThrottle: GenerationThrottle | null
}

/** `permitLimit` requests per `windowSeconds`, per client. */
export interface RateLimit {
  /** point, line, points, intervisibility, model or panorama */
  policy: string
  permitLimit: number
  windowSeconds: number
}

export interface GenerationThrottle {
  /** Generations per window */
  permitLimit: number
  windowSeconds: number
  /** Generations and exports running at once */
  concurrency: number
}

export interface Account {
  id: string
  email: string
  createdAt: string
  plan: AccountPlan
  /** When the plan ends and the account is back on Free; null = no end. */
  planUntil: string | null
  isAdmin: boolean
  usage: AccountUsage
  /** The Paddle subscription, current or last; null when the account never subscribed. */
  subscription: Subscription | null
}

/** active, trialing, past_due (Paddle is retrying the payment), paused or canceled. */
export type SubscriptionStatus = 'active' | 'trialing' | 'past_due' | 'paused' | 'canceled'

export interface Subscription {
  status: SubscriptionStatus | string
  /** The plan it pays for */
  planId: string | null
  /** Next payment (ISO); null once canceled or scheduled to end */
  renewsAt: string | null
  /** When a scheduled cancellation takes effect (ISO): the plan stays until then */
  endsAt: string | null
  /** Per billing cycle, in the currency's minor unit, before taxes and discounts */
  amount: number | null
  currency: string | null
  /** day, week, month or year */
  interval: string | null
  frequency: number | null
}

/** GET api/billing/plans: Free and the plans for sale, and what Paddle.js needs. */
export interface BillingPlans {
  /** Paid plans can be bought */
  checkout: boolean
  environment: 'sandbox' | 'production'
  /** Paddle.js client-side token; null when checkout is false */
  clientToken: string | null
  plans: BillingPlan[]
}

export interface BillingPlan {
  plan: AccountPlan
  /** Paddle price of the checkout; null for Free */
  priceId: string | null
}

export interface ApiKeyInfo {
  id: string
  name: string
  /** The key's first characters, to tell keys apart. */
  prefix: string
  createdAt: string
  lastUsedAt: string | null
}

export interface NewApiKey {
  /** Shown once: the API never returns it again. */
  key: string
  info: ApiKeyInfo
}

// ---------- Admin dashboard (api/admin) ----------

export type AccountStatus = 'active' | 'suspended'

export interface AdminUser {
  id: string
  email: string
  status: AccountStatus
  isAdmin: boolean
  /** The plan in force (free once planUntil has passed). */
  planId: string
  planName: string
  planUntil: string | null
  createdAt: string
  lastLoginAt: string | null
  activeKeys: number
}

export interface AdminUserPage {
  total: number
  page: number
  pageSize: number
  items: AdminUser[]
}

export interface AdminUserDetail {
  user: AdminUser
  usage: AccountUsage
  keys: ApiKeyInfo[]
  subscription: Subscription | null
}

/** Subscriptions of one plan and status. */
export interface SubscriptionCount {
  planId: string | null
  status: string
  count: number
}

/** Monthly recurring revenue of one currency, in its minor unit (active and past-due subscriptions). */
export interface MonthlyRevenue {
  currency: string
  amount: number
  subscriptions: number
}

export interface BillingSummary {
  subscriptions: SubscriptionCount[]
  monthlyRevenue: MonthlyRevenue[]
}

/** One Paddle notification and how it went: processedAt null = failed (Paddle sends it again). */
export interface BillingEvent {
  eventId: string
  eventType: string
  occurredAt: string
  receivedAt: string
  processedAt: string | null
  result: string | null
  error: string | null
  subscriptionId: string | null
}

/** Only the fields to change; planUntil goes with planId. */
export interface AdminUserChange {
  planId?: string
  planUntil?: string | null
  status?: AccountStatus
  isAdmin?: boolean
}

export interface AdminPlan {
  id: string
  name: string
  monthlyElevation: number | null
  monthlyGeneration: number | null
  rateMultiplier: number
  /** null = the server's default */
  generationWindowSeconds: number | null
  generationConcurrency: number | null
  paddlePriceId: string | null
  active: boolean
  /** Users whose stored plan this is */
  users: number
  /** The limits in effect on the metered endpoints: the server's, times the multiplier (empty from an older API). */
  rateLimits: RateLimit[]
  /** The generation throttle in effect: the plan's settings, else the server's; null from an older API. */
  generationThrottle: GenerationThrottle | null
}

export type AdminPlanRequest = Omit<AdminPlan, 'users' | 'rateLimits' | 'generationThrottle'>

/** registered: signed-in accounts and keys; site: anonymous calls from the site; other: anonymous calls from elsewhere. */
export type UsageAudience = 'registered' | 'site' | 'other'
export type UsageBucket = 'elevation' | 'generation'

export interface DailyUsageRow {
  /** yyyy-mm-dd (UTC) */
  day: string
  bucket: UsageBucket
  audience: UsageAudience
  requests: number
  rejectedRate: number
  rejectedQuota: number
  rejectedAuth: number
  clients: number
}

export interface TopUser {
  userId: string
  email: string
  planId: string
  elevation: number
  generation: number
  rejected: number
}

/** An anonymous client, as a pseudonym (never its IP address). */
export interface TopAnonymous {
  clientKey: string
  fromSite: boolean
  fromElsewhere: boolean
  elevation: number
  generation: number
  rejected: number
  days: number
}

export interface GateImpactDay {
  day: string
  clients: number
  requests: number
  refused: number
}

/** Anonymous clients calling from outside the site: the ones Accounts:RequireKeyAfter will refuse. */
export interface GateImpact {
  clients: number
  requests: number
  refused: number
  days: GateImpactDay[]
}

export interface AuditEntry {
  id: number
  at: string
  adminId: string
  adminEmail: string | null
  action: string
  target: string
  /** JSON text of the request */
  details: string
}
