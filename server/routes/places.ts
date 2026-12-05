import { Router } from "express";
import crypto from "crypto";
import db, { logAudit } from "../db/database.js";
import {
  authenticate,
  requireFamilyMember,
  AuthenticatedRequest,
} from "../middleware/auth.js";

const router = Router();

function getMapplsConfig() {
  const apiKey = process.env.MAPPLS_API_KEY?.trim() || null;
  const accessToken = process.env.MAPPLS_ACCESS_TOKEN?.trim() || apiKey;
  return { apiKey, accessToken };
}

function getMapplsKeyword(category: string): string {
  const map: Record<string, string> = {
    grocery: "supermarket;grocery",
    supermarket: "supermarket;grocery",
    pharmacy: "pharmacy;medical store",
    hospital: "hospital;clinic",
    restaurant: "restaurant;food",
    cafe: "cafe",
    barbershop: "salon;barber",
    salon: "salon;beauty",
    stationery: "stationery;book",
    repair: "hardware;repair",
    bank: "bank;atm",
    atm: "atm;bank",
  };
  const lower = category.toLowerCase();
  for (const k of Object.keys(map)) {
    if (lower.includes(k)) return map[k];
  }
  return lower || "grocery";
}

function getPhotonQuery(category: string): string {
  const map: Record<string, string> = {
    grocery: "supermarket",
    supermarket: "supermarket",
    pharmacy: "pharmacy",
    hospital: "hospital",
    restaurant: "restaurant",
    cafe: "cafe",
    barbershop: "salon",
    salon: "salon",
    bank: "bank",
    atm: "atm",
  };
  const lower = category.toLowerCase();
  for (const k of Object.keys(map)) {
    if (lower.includes(k)) return map[k];
  }
  return lower || "supermarket";
}

function calculateDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

function getOsmOverpassFilter(category: string, rad: number, lat: number, lon: number): string {
  const lower = category.toLowerCase();
  if (lower.includes("pharmacy")) {
    return `
      node["amenity"="pharmacy"](around:${rad},${lat},${lon});
      way["amenity"="pharmacy"](around:${rad},${lat},${lon});
      node["shop"="chemist"](around:${rad},${lat},${lon});
      way["shop"="chemist"](around:${rad},${lat},${lon});
      node["healthcare"="pharmacy"](around:${rad},${lat},${lon});
    `;
  }
  if (lower.includes("hospital")) {
    return `
      node["amenity"~"hospital|clinic|doctors"](around:${rad},${lat},${lon});
      way["amenity"~"hospital|clinic"](around:${rad},${lat},${lon});
    `;
  }
  if (lower.includes("grocery") || lower.includes("supermarket")) {
    return `
      node["shop"~"supermarket|convenience|grocery|general|greengrocer"](around:${rad},${lat},${lon});
      way["shop"~"supermarket|convenience|grocery"](around:${rad},${lat},${lon});
    `;
  }
  if (lower.includes("barber") || lower.includes("salon")) {
    return `
      node["shop"~"hairdresser|beauty"](around:${rad},${lat},${lon});
      way["shop"~"hairdresser|beauty"](around:${rad},${lat},${lon});
    `;
  }
  if (lower.includes("bank") || lower.includes("atm")) {
    return `
      node["amenity"~"bank|atm"](around:${rad},${lat},${lon});
      way["amenity"="bank"](around:${rad},${lat},${lon});
    `;
  }
  return `
    node["amenity"~"restaurant|cafe|fast_food"](around:${rad},${lat},${lon});
    way["amenity"~"restaurant|cafe"](around:${rad},${lat},${lon});
  `;
}

async function fetchPhotonPlaces(lat: number, lon: number, rad: number, cat: string) {
  const q = encodeURIComponent(getPhotonQuery(cat));
  const url = `https://photon.komoot.io/api/?q=${q}&lat=${lat}&lon=${lon}&limit=25`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "HomeSyncHousehold/1.0" },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json();
    const features = data.features || [];
    const maxAllowed = Math.max(rad * 3, 12000);

    return features
      .map((f: any, idx: number) => {
        const pLon = f.geometry?.coordinates?.[0];
        const pLat = f.geometry?.coordinates?.[1];
        const props = f.properties || {};
        if (!pLat || !pLon) return null;

        const dist = calculateDistanceMeters(lat, lon, pLat, pLon);
        if (dist > maxAllowed) return null;

        const road = props.street || null;
        const area = props.locality || props.district || props.suburb || props.city || null;
        const rawName = props.name && props.name.toLowerCase() !== cat ? props.name : null;
        const displayName = rawName || (road ? `${cat.charAt(0).toUpperCase() + cat.slice(1)} (${road})` : props.name || cat);
        const address = [road, area, props.state].filter(Boolean).join(", ") || null;

        return {
          id: props.osm_id || `photon-${idx}`,
          name: displayName,
          category: cat,
          latitude: pLat,
          longitude: pLon,
          road,
          area,
          address,
          distance_meters: dist,
          phone: null,
          website: null,
          opening_hours: null,
          wheelchair: null,
        };
      })
      .filter(Boolean)
      .sort((a: any, b: any) => (a.distance_meters || 0) - (b.distance_meters || 0));
  } catch {
    clearTimeout(timer);
    return [];
  }
}

// Map provider configuration (Mappls India Maps + Satellite)
router.get("/:familyId/places-config", authenticate, requireFamilyMember, (_req: AuthenticatedRequest, res) => {
  const { apiKey } = getMapplsConfig();
  res.json({
    provider: "mappls",
    mapplsConfigured: Boolean(apiKey),
    mapplsApiKey: apiKey,
    defaultCenter: { lat: 28.6139, lng: 77.2090 },
    region: "IND",
  });
});

// Live Nearby Places Search (Mappls -> Overpass -> Photon multi-provider with road names)
router.get("/:familyId/search", authenticate, requireFamilyMember, async (req: AuthenticatedRequest, res) => {
  const { latitude, longitude, radius = 2500, category = "grocery", query } = req.query;

  if (!latitude || !longitude) {
    return res.status(400).json({ error: "Latitude and longitude coordinates are required for place search." });
  }

  const lat = parseFloat(latitude as string);
  const lon = parseFloat(longitude as string);
  const rad = Math.min(Math.max(parseInt(radius as string, 10) || 2500, 500), 10000);
  const cat = (category as string).toLowerCase();

  const queryHash = crypto
    .createHash("sha256")
    .update(`v2_${lat.toFixed(3)}_${lon.toFixed(3)}_${rad}_${cat}_${query || ""}`)
    .digest("hex");

  // Check cache (never serve empty cached arrays)
  const nowIso = new Date().toISOString();
  const cached = (await db
    .prepare(`
      SELECT response_json FROM places_cache
      WHERE query_hash = ? AND expires_at > ?
    `)
    .get(queryHash, nowIso)) as any;

  if (cached) {
    try {
      const parsed = JSON.parse(cached.response_json);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return res.json({ places: parsed, source: "cache" });
      }
    } catch {}
  }

  try {
    // 1. Prefer Mappls India Places API when configured
    const { accessToken } = getMapplsConfig();
    if (accessToken) {
      try {
        const keywords = encodeURIComponent(getMapplsKeyword(cat));
        const mapplsUrl = `https://atlas.mappls.com/api/places/nearby/json?keywords=${keywords}&refLocation=${lat},${lon}&radius=${rad}&region=IND&sortBy=distance`;
        const mapplsCtrl = new AbortController();
        const mapplsTimer = setTimeout(() => mapplsCtrl.abort(), 5000);
        const mapplsRes = await fetch(mapplsUrl, {
          headers: { Authorization: `bearer ${accessToken}` },
          signal: mapplsCtrl.signal,
        });
        clearTimeout(mapplsTimer);

        if (mapplsRes.ok) {
          const mapplsJson = await mapplsRes.json();
          const locs = mapplsJson.suggestedLocations || [];
          if (Array.isArray(locs) && locs.length > 0) {
            const mapplsPlaces = locs
              .map((loc: any, idx: number) => {
                const pLat = typeof loc.latitude === "number" ? loc.latitude : parseFloat(loc.latitude);
                const pLon = typeof loc.longitude === "number" ? loc.longitude : parseFloat(loc.longitude);
                if (!pLat || !pLon) return null;
                return {
                  id: loc.eLoc || `mappls-${idx}`,
                  name: loc.placeName || loc.keywords?.[0] || cat,
                  category: cat,
                  latitude: pLat,
                  longitude: pLon,
                  road: loc.street || null,
                  area: loc.locality || null,
                  address: loc.placeAddress || null,
                  distance_meters: typeof loc.distance === "number" ? loc.distance : calculateDistanceMeters(lat, lon, pLat, pLon),
                  phone: null,
                  website: null,
                  opening_hours: null,
                  wheelchair: null,
                };
              })
              .filter(Boolean);

            if (mapplsPlaces.length > 0) {
              const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
              await db
                .prepare(`
                  INSERT INTO places_cache (query_hash, latitude, longitude, radius_meters, category, response_json, expires_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?)
                  ON CONFLICT(query_hash) DO UPDATE SET response_json = excluded.response_json, expires_at = excluded.expires_at
                `)
                .run(queryHash, lat, lon, rad, cat, JSON.stringify(mapplsPlaces), expiresAt);
              return res.json({ places: mapplsPlaces, source: "mappls" });
            }
          }
        }
      } catch (mapplsErr: any) {
        console.warn("Mappls nearby fallback:", mapplsErr.message);
      }
    }

    // 2. Query Overpass API with India-complete tag filters
    let places: any[] = [];
    try {
      const filterBody = getOsmOverpassFilter(cat, rad, lat, lon);
      const overpassQuery = `
        [out:json][timeout:6];
        (
          ${filterBody}
        );
        out center 25;
      `;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5500);
      const osmRes = await fetch("https://overpass-api.de/api/interpreter", {
        method: "POST",
        headers: {
          "User-Agent": "HomeSyncHousehold/1.0",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: "data=" + encodeURIComponent(overpassQuery),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (osmRes.ok) {
        const osmData = await osmRes.json();
        const elements = osmData.elements || [];
        places = elements
          .map((el: any) => {
            const placeLat = el.lat || el.center?.lat;
            const placeLon = el.lon || el.center?.lon;
            const tags = el.tags || {};
            const road = tags["addr:street"] || tags["addr:place"] || null;
            const area = tags["addr:suburb"] || tags["addr:neighbourhood"] || tags["addr:city"] || null;
            const rawName = tags.name || tags["brand"] || null;
            const name = rawName || (road ? `${cat.charAt(0).toUpperCase() + cat.slice(1)} (${road})` : `${tags.shop || tags.amenity || cat}`);
            const address =
              [tags["addr:housenumber"], road, area].filter(Boolean).join(", ") ||
              tags["addr:full"] ||
              null;

            const distanceM = placeLat && placeLon ? calculateDistanceMeters(lat, lon, placeLat, placeLon) : null;

            return {
              id: el.id,
              name,
              category: cat,
              latitude: placeLat,
              longitude: placeLon,
              road,
              area,
              address,
              distance_meters: distanceM,
              phone: tags.phone || tags["contact:phone"] || null,
              website: tags.website || tags["contact:website"] || null,
              opening_hours: tags.opening_hours || null,
              wheelchair: tags.wheelchair || null,
            };
          })
          .filter((p: any) => p.name && p.latitude && p.longitude)
          .sort((a: any, b: any) => (a.distance_meters || 0) - (b.distance_meters || 0));
      }
    } catch (overpassErr: any) {
      console.warn("Overpass fallback to Photon:", overpassErr.message);
    }

    // 3. Fast Photon fallback/enrichment when Overpass returns < 3 places or times out
    if (places.length < 3) {
      const photonPlaces = await fetchPhotonPlaces(lat, lon, rad, cat);
      const seen = new Set(places.map((p: any) => `${p.latitude.toFixed(4)}_${p.longitude.toFixed(4)}`));
      for (const pp of photonPlaces) {
        const key = `${pp.latitude.toFixed(4)}_${pp.longitude.toFixed(4)}`;
        if (!seen.has(key)) {
          places.push(pp);
          seen.add(key);
        }
      }
      places.sort((a: any, b: any) => (a.distance_meters || 0) - (b.distance_meters || 0));
    }

    if (places.length > 0) {
      const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
      await db
        .prepare(`
          INSERT INTO places_cache (query_hash, latitude, longitude, radius_meters, category, response_json, expires_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(query_hash) DO UPDATE SET
            response_json = excluded.response_json,
            expires_at = excluded.expires_at
        `)
        .run(queryHash, lat, lon, rad, cat, JSON.stringify(places), expiresAt);
    }

    res.json({ places, source: "live" });
  } catch (err: any) {
    console.error("Place provider search error:", err.message);
    res.json({
      places: [],
      warning: "Nearby place search provider is currently unavailable: " + err.message,
    });
  }
});

// Saved Household Locations
router.get("/:familyId/saved", authenticate, requireFamilyMember, async (req: AuthenticatedRequest, res) => {
  const familyId = parseInt(req.params.familyId, 10);
  const locations = await db
    .prepare(`SELECT * FROM saved_locations WHERE family_id = ? ORDER BY created_at ASC`)
    .all(familyId);
  res.json({ locations });
});

router.post("/:familyId/saved", authenticate, requireFamilyMember, async (req: AuthenticatedRequest, res) => {
  const familyId = parseInt(req.params.familyId, 10);
  const { name, category = "General", address, latitude, longitude, notes } = req.body;

  if (!name || latitude === undefined || longitude === undefined) {
    return res.status(400).json({ error: "Name, latitude, and longitude are required." });
  }

  const result = await db
    .prepare(`
      INSERT INTO saved_locations (family_id, owner_user_id, name, category, address, latitude, longitude, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      familyId,
      req.user!.id,
      name.trim(),
      category,
      address || null,
      parseFloat(latitude),
      parseFloat(longitude),
      notes || null
    );

  const loc = await db.prepare("SELECT * FROM saved_locations WHERE id = ?").get(result.lastInsertRowid);
  await logAudit(familyId, req.user!.id, "SAVED_LOCATION_ADDED", "saved_locations", Number(result.lastInsertRowid), { name });

  res.status(201).json({ location: loc });
});

router.delete("/:familyId/saved/:id", authenticate, requireFamilyMember, async (req: AuthenticatedRequest, res) => {
  const familyId = parseInt(req.params.familyId, 10);
  const id = parseInt(req.params.id, 10);

  await db.prepare("DELETE FROM saved_locations WHERE id = ? AND family_id = ?").run(id, familyId);
  res.json({ message: "Saved location removed." });
});

export default router;
