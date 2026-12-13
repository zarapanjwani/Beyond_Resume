import { pool } from '../db/pool.js';
import { logger } from '../config/logger.js';

/**
 * Indian cities and large towns with approximate coordinates. Used for nearby-city
 * discovery and for reading job locations, so most searches need no network call.
 * A city that is not listed is looked up once through OpenStreetMap (Nominatim) and cached.
 * Format: name, state, lat, lon, other spellings.
 */
type Row = [string, string, number, number, string[]?];
const ROWS: Row[] = [
  // Gujarat
  ['Ahmedabad', 'Gujarat', 23.0225, 72.5714, ['amdavad']], ['Gandhinagar', 'Gujarat', 23.2156, 72.6369, ['gift city']], ['Sanand', 'Gujarat', 22.9926, 72.3815],
  ['Kalol', 'Gujarat', 23.2464, 72.4964], ['Mehsana', 'Gujarat', 23.588, 72.3693, ['mahesana']], ['Nadiad', 'Gujarat', 22.6916, 72.8634], ['Anand', 'Gujarat', 22.5645, 72.9289],
  ['Dholka', 'Gujarat', 22.7275, 72.4425], ['Kadi', 'Gujarat', 23.299, 72.3325], ['Bavla', 'Gujarat', 22.8302, 72.3626], ['Dehgam', 'Gujarat', 23.1684, 72.8106],
  ['Vadodara', 'Gujarat', 22.3072, 73.1812, ['baroda']], ['Surat', 'Gujarat', 21.1702, 72.8311], ['Rajkot', 'Gujarat', 22.3039, 70.8022], ['Bhavnagar', 'Gujarat', 21.7645, 72.1519],
  ['Jamnagar', 'Gujarat', 22.4707, 70.0577], ['Bharuch', 'Gujarat', 21.7051, 72.9959], ['Ankleshwar', 'Gujarat', 21.6264, 73.0152], ['Vapi', 'Gujarat', 20.3893, 72.9106],
  ['Navsari', 'Gujarat', 20.9467, 72.952], ['Valsad', 'Gujarat', 20.5992, 72.9342], ['Morbi', 'Gujarat', 22.8173, 70.8377], ['Junagadh', 'Gujarat', 21.5222, 70.4579],
  ['Gandhidham', 'Gujarat', 23.0753, 70.1337], ['Bhuj', 'Gujarat', 23.242, 69.6669], ['Halol', 'Gujarat', 22.503, 73.4718], ['Palanpur', 'Gujarat', 24.1725, 72.438], ['Himmatnagar', 'Gujarat', 23.598, 72.9663],
  // Maharashtra and Goa
  ['Mumbai', 'Maharashtra', 19.076, 72.8777, ['bombay', 'mumbai suburban']], ['Navi Mumbai', 'Maharashtra', 19.033, 73.0297], ['Thane', 'Maharashtra', 19.2183, 72.9781],
  ['Kalyan', 'Maharashtra', 19.2403, 73.1305], ['Bhiwandi', 'Maharashtra', 19.2813, 73.0483], ['Vasai-Virar', 'Maharashtra', 19.3919, 72.8397, ['vasai', 'virar']], ['Panvel', 'Maharashtra', 18.9894, 73.1175],
  ['Pune', 'Maharashtra', 18.5204, 73.8567, ['poona']], ['Pimpri-Chinchwad', 'Maharashtra', 18.6298, 73.7997, ['pimpri', 'chinchwad']], ['Hinjewadi', 'Maharashtra', 18.5913, 73.7389],
  ['Chakan', 'Maharashtra', 18.7606, 73.8636], ['Nashik', 'Maharashtra', 19.9975, 73.7898, ['nasik']], ['Nagpur', 'Maharashtra', 21.1458, 79.0882],
  ['Chhatrapati Sambhajinagar', 'Maharashtra', 19.8762, 75.3433, ['aurangabad']], ['Kolhapur', 'Maharashtra', 16.705, 74.2433], ['Solapur', 'Maharashtra', 17.6599, 75.9064],
  ['Amravati', 'Maharashtra', 20.9374, 77.7796], ['Lonavala', 'Maharashtra', 18.7546, 73.4062],
  ['Panaji', 'Goa', 15.4909, 73.8278, ['panjim']], ['Margao', 'Goa', 15.2832, 73.9862, ['madgaon']], ['Vasco da Gama', 'Goa', 15.386, 73.844],
  // Karnataka
  ['Bengaluru', 'Karnataka', 12.9716, 77.5946, ['bangalore', 'bengaluru urban', 'blr']], ['Electronic City', 'Karnataka', 12.8452, 77.6602], ['Whitefield', 'Karnataka', 12.9698, 77.75],
  ['Mysuru', 'Karnataka', 12.2958, 76.6394, ['mysore']], ['Mangaluru', 'Karnataka', 12.9141, 74.856, ['mangalore']], ['Hubballi', 'Karnataka', 15.3647, 75.124, ['hubli', 'hubli-dharwad']],
  ['Belagavi', 'Karnataka', 15.8497, 74.4977, ['belgaum']], ['Tumakuru', 'Karnataka', 13.3379, 77.1173, ['tumkur']], ['Davanagere', 'Karnataka', 14.4644, 75.9218], ['Udupi', 'Karnataka', 13.3409, 74.7421],
  ['Manipal', 'Karnataka', 13.3525, 74.7928],
  // Telangana and Andhra Pradesh
  ['Hyderabad', 'Telangana', 17.385, 78.4867, ['hyd', 'cyberabad']], ['Secunderabad', 'Telangana', 17.4399, 78.4983], ['Warangal', 'Telangana', 17.9689, 79.5941],
  ['Visakhapatnam', 'Andhra Pradesh', 17.6868, 83.2185, ['vizag']], ['Vijayawada', 'Andhra Pradesh', 16.5062, 80.648], ['Guntur', 'Andhra Pradesh', 16.3067, 80.4365],
  ['Amaravati', 'Andhra Pradesh', 16.5131, 80.5165], ['Tirupati', 'Andhra Pradesh', 13.6288, 79.4192], ['Kakinada', 'Andhra Pradesh', 16.9891, 82.2475], ['Nellore', 'Andhra Pradesh', 14.4426, 79.9865],
  // Tamil Nadu, Puducherry, Kerala
  ['Chennai', 'Tamil Nadu', 13.0827, 80.2707, ['madras']], ['Sriperumbudur', 'Tamil Nadu', 12.9675, 79.9419], ['Chengalpattu', 'Tamil Nadu', 12.6819, 79.9888], ['Kanchipuram', 'Tamil Nadu', 12.8342, 79.7036],
  ['Coimbatore', 'Tamil Nadu', 11.0168, 76.9558, ['kovai']], ['Madurai', 'Tamil Nadu', 9.9252, 78.1198], ['Tiruchirappalli', 'Tamil Nadu', 10.7905, 78.7047, ['trichy']], ['Salem', 'Tamil Nadu', 11.6643, 78.146],
  ['Tiruppur', 'Tamil Nadu', 11.1085, 77.3411, ['tirupur']], ['Vellore', 'Tamil Nadu', 12.9165, 79.1325], ['Erode', 'Tamil Nadu', 11.341, 77.7172], ['Tirunelveli', 'Tamil Nadu', 8.7139, 77.7567],
  ['Hosur', 'Tamil Nadu', 12.7409, 77.8253], ['Puducherry', 'Puducherry', 11.9416, 79.8083, ['pondicherry', 'pondy']],
  ['Kochi', 'Kerala', 9.9312, 76.2673, ['cochin', 'ernakulam', 'kakkanad', 'infopark']], ['Thiruvananthapuram', 'Kerala', 8.5241, 76.9366, ['trivandrum', 'technopark']],
  ['Kozhikode', 'Kerala', 11.2588, 75.7804, ['calicut']], ['Thrissur', 'Kerala', 10.5276, 76.2144, ['trichur']], ['Kollam', 'Kerala', 8.8932, 76.6141], ['Kannur', 'Kerala', 11.8745, 75.3704],
  ['Palakkad', 'Kerala', 10.7867, 76.6548], ['Alappuzha', 'Kerala', 9.4981, 76.3388, ['alleppey']],
  // Delhi NCR
  ['New Delhi', 'Delhi', 28.6139, 77.209, ['delhi', 'delhi ncr', 'ncr']], ['Gurugram', 'Haryana', 28.4595, 77.0266, ['gurgaon']], ['Noida', 'Uttar Pradesh', 28.5355, 77.391],
  ['Greater Noida', 'Uttar Pradesh', 28.4744, 77.504], ['Ghaziabad', 'Uttar Pradesh', 28.6692, 77.4538], ['Faridabad', 'Haryana', 28.4089, 77.3178], ['Sonipat', 'Haryana', 28.9931, 77.0151],
  ['Manesar', 'Haryana', 28.354, 76.9375], ['Bahadurgarh', 'Haryana', 28.692, 76.924], ['Meerut', 'Uttar Pradesh', 28.9845, 77.7064],
  // North
  ['Chandigarh', 'Chandigarh', 30.7333, 76.7794, ['tricity']], ['Mohali', 'Punjab', 30.7046, 76.7179, ['sas nagar']], ['Panchkula', 'Haryana', 30.6942, 76.8606], ['Zirakpur', 'Punjab', 30.6425, 76.8173],
  ['Ludhiana', 'Punjab', 30.901, 75.8573], ['Amritsar', 'Punjab', 31.634, 74.8723], ['Jalandhar', 'Punjab', 31.326, 75.5762], ['Patiala', 'Punjab', 30.3398, 76.3869],
  ['Dehradun', 'Uttarakhand', 30.3165, 78.0322], ['Haridwar', 'Uttarakhand', 29.9457, 78.1642], ['Roorkee', 'Uttarakhand', 29.8543, 77.888], ['Shimla', 'Himachal Pradesh', 31.1048, 77.1734],
  ['Jammu', 'Jammu and Kashmir', 32.7266, 74.857], ['Srinagar', 'Jammu and Kashmir', 34.0837, 74.7973], ['Karnal', 'Haryana', 29.6857, 76.9905], ['Panipat', 'Haryana', 29.3909, 76.9635],
  ['Ambala', 'Haryana', 30.3782, 76.7767], ['Hisar', 'Haryana', 29.1492, 75.7217], ['Rohtak', 'Haryana', 28.8955, 76.6066],
  ['Jaipur', 'Rajasthan', 26.9124, 75.7873], ['Jodhpur', 'Rajasthan', 26.2389, 73.0243], ['Udaipur', 'Rajasthan', 24.5854, 73.7125], ['Kota', 'Rajasthan', 25.2138, 75.8648],
  ['Ajmer', 'Rajasthan', 26.4499, 74.6399], ['Bikaner', 'Rajasthan', 28.0229, 73.3119], ['Bhiwadi', 'Rajasthan', 28.2104, 76.8606], ['Neemrana', 'Rajasthan', 27.9881, 76.386],
  ['Lucknow', 'Uttar Pradesh', 26.8467, 80.9462], ['Kanpur', 'Uttar Pradesh', 26.4499, 80.3319], ['Agra', 'Uttar Pradesh', 27.1767, 78.0081], ['Varanasi', 'Uttar Pradesh', 25.3176, 82.9739, ['banaras']],
  ['Prayagraj', 'Uttar Pradesh', 25.4358, 81.8463, ['allahabad']], ['Bareilly', 'Uttar Pradesh', 28.367, 79.4304], ['Aligarh', 'Uttar Pradesh', 27.8974, 78.088], ['Gorakhpur', 'Uttar Pradesh', 26.7606, 83.3732],
  ['Mathura', 'Uttar Pradesh', 27.4924, 77.6737], ['Jhansi', 'Uttar Pradesh', 25.4484, 78.5685],
  ['Indore', 'Madhya Pradesh', 22.7196, 75.8577], ['Bhopal', 'Madhya Pradesh', 23.2599, 77.4126], ['Gwalior', 'Madhya Pradesh', 26.2183, 78.1828], ['Jabalpur', 'Madhya Pradesh', 23.1815, 79.9864],
  ['Ujjain', 'Madhya Pradesh', 23.1765, 75.7885], ['Pithampur', 'Madhya Pradesh', 22.611, 75.679], ['Dewas', 'Madhya Pradesh', 22.9676, 76.0534],
  // East and North-east
  ['Kolkata', 'West Bengal', 22.5726, 88.3639, ['calcutta']], ['Howrah', 'West Bengal', 22.5958, 88.2636], ['Bidhannagar', 'West Bengal', 22.5867, 88.4171, ['salt lake', 'salt lake city', 'sector v']],
  ['New Town', 'West Bengal', 22.5958, 88.4795, ['rajarhat']], ['Durgapur', 'West Bengal', 23.5204, 87.3119], ['Asansol', 'West Bengal', 23.6739, 86.9524], ['Siliguri', 'West Bengal', 26.7271, 88.3953],
  ['Kharagpur', 'West Bengal', 22.346, 87.232], ['Bhubaneswar', 'Odisha', 20.2961, 85.8245], ['Cuttack', 'Odisha', 20.4625, 85.883], ['Rourkela', 'Odisha', 22.2604, 84.8536],
  ['Patna', 'Bihar', 25.5941, 85.1376], ['Ranchi', 'Jharkhand', 23.3441, 85.3096], ['Jamshedpur', 'Jharkhand', 22.8046, 86.2029], ['Dhanbad', 'Jharkhand', 23.7957, 86.4304], ['Bokaro', 'Jharkhand', 23.6693, 86.1511],
  ['Guwahati', 'Assam', 26.1445, 91.7362], ['Shillong', 'Meghalaya', 25.5788, 91.8933], ['Gangtok', 'Sikkim', 27.3389, 88.6065], ['Agartala', 'Tripura', 23.8315, 91.2868], ['Imphal', 'Manipur', 24.817, 93.9368],
  ['Raipur', 'Chhattisgarh', 21.2514, 81.6296], ['Bhilai', 'Chhattisgarh', 21.1938, 81.3509], ['Bilaspur', 'Chhattisgarh', 22.0797, 82.1409],
];

export type Place = { name: string; state: string; country: string; lat: number; lon: number };

export const PLACES: Place[] = ROWS.map(([name, state, lat, lon]) => ({ name, state, country: 'India', lat, lon }));

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** every spelling (lowercase) -> place */
const BY_NAME = new Map<string, Place>();
ROWS.forEach(([name, , , , aliases], i) => {
  for (const n of [name, ...(aliases ?? [])]) BY_NAME.set(norm(n), PLACES[i]!);
});
/** Longest spellings first, so "navi mumbai" wins over "mumbai" and "greater noida" over "noida". */
const SPELLINGS = [...BY_NAME.keys()].sort((a, b) => b.length - a.length);

export const findPlace = (name: string): Place | null => BY_NAME.get(norm(name)) ?? null;

/** Great-circle distance in km. */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Listed places within radius of a point, nearest first (the centre itself excluded). */
export function nearbyPlaces(center: { lat: number; lon: number; name?: string }, radiusKm: number): Array<Place & { km: number }> {
  return PLACES.map((p) => ({ ...p, km: Math.round(distanceKm(center, p)) }))
    .filter((p) => p.km <= radiusKm && p.name !== center.name && p.km > 0.5)
    .sort((a, b) => a.km - b.km);
}

/** Every listed city mentioned in a free-text location, in the order of the text. */
export function placesInText(text: string): Place[] {
  let hay = ` ${norm(text)} `;
  const found: Array<{ at: number; p: Place }> = [];
  for (const s of SPELLINGS) {
    const at = hay.indexOf(` ${s} `);
    if (at === -1) continue;
    const p = BY_NAME.get(s)!;
    if (!found.some((f) => f.p === p)) found.push({ at, p });
    hay = hay.slice(0, at) + ' '.repeat(s.length + 2) + hay.slice(at + s.length + 2); // so "mumbai" is not found again inside "navi mumbai"
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.p);
}

/** Suggestions for the city box: listed places whose name or spelling starts with (or contains) the text. */
export function suggestPlaces(q: string, limit = 8): Place[] {
  const n = norm(q);
  if (!n) return [];
  const starts = new Set<Place>();
  const contains = new Set<Place>();
  for (const [s, p] of BY_NAME) {
    if (s.startsWith(n)) starts.add(p);
    else if (s.includes(n)) contains.add(p);
  }
  return [...starts, ...[...contains].filter((p) => !starts.has(p))].slice(0, limit);
}

/* ------------------------------------------------------------------ OpenStreetMap fallback */

let lastNominatim = 0;

/**
 * Look up a place that is not in the list. Nominatim's policy allows light use: at most one
 * request a second, an identifying User-Agent, and results cached. We do all three.
 */
export async function geocode(q: string, f: typeof fetch = fetch): Promise<Place | null> {
  const key = norm(q);
  if (key.length < 3) return null;
  const known = findPlace(key);
  if (known) return known;
  const cached = await pool.query<{ name: string | null; state: string | null; country: string | null; lat: number | null; lon: number | null }>('SELECT name, state, country, lat, lon FROM geo_cache WHERE query=$1', [key]);
  if (cached.rows[0]) {
    const c = cached.rows[0];
    return c.name && c.lat !== null && c.lon !== null ? { name: c.name, state: c.state ?? '', country: c.country ?? 'India', lat: c.lat, lon: c.lon } : null;
  }
  const wait = lastNominatim + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastNominatim = Date.now();
  let place: Place | null = null;
  try {
    const p = new URLSearchParams({ q: key, countrycodes: 'in', format: 'jsonv2', addressdetails: '1', limit: '1' });
    const res = await f(`https://nominatim.openstreetmap.org/search?${p}`, { headers: { 'User-Agent': 'BeyondResume-JobDiscovery/1.0 (self-hosted career app)', Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = (await res.json()) as Array<{ lat: string; lon: string; name?: string; address?: { city?: string; town?: string; village?: string; state?: string; country?: string } }>;
    const r = rows[0];
    if (r) {
      const a = r.address ?? {};
      place = { name: a.city ?? a.town ?? a.village ?? r.name ?? q.trim(), state: a.state ?? '', country: a.country ?? 'India', lat: Number(r.lat), lon: Number(r.lon) };
    }
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : 'failed' }, 'City lookup failed');
    return null; // not cached, so it is tried again later
  }
  await pool.query('INSERT INTO geo_cache (query, name, state, country, lat, lon) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (query) DO NOTHING',
    [key, place?.name ?? null, place?.state ?? null, place?.country ?? null, place?.lat ?? null, place?.lon ?? null]);
  return place;
}
