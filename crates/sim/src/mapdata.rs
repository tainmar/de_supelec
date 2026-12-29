//! The compiled map, written by tools/map/compile.mjs from maps/src/*.map.
//! Layout: "DSMP", header length (u32), JSON header, then the arrays the header describes, each aligned on 4 bytes.
//! Only what collisions need is kept: the rest is for the browser to draw.
use crate::math::V3;
use serde_json::Value;
use std::collections::HashMap;

pub mod contents {
    pub const EMPTY: i32 = -1;
    pub const SOLID: i32 = -2;
    pub const SKY: i32 = -6;
    pub const CLIP: i32 = -8;
}

/// The keys of one entity of the map, all text as in the .map files.
#[derive(Clone, Debug, Default)]
pub struct Entity(HashMap<String, String>);

impl Entity {
    pub fn get(&self, key: &str) -> Option<&str> {
        self.0.get(key).map(String::as_str)
    }
}

/// "1 -2.5 3" as numbers. What is not a number is left out.
pub fn numbers(text: &str) -> Vec<f64> {
    text.split_whitespace().filter_map(|n| n.parse().ok()).collect()
}

pub struct Model {
    pub mins: V3,
    pub maxs: V3,
    pub firstbrush: usize,
    pub numbrushes: usize,
}

pub struct MapData {
    pub entities: Vec<Entity>,
    pub models: Vec<Model>,
    pub planes: Vec<[f64; 4]>,
    /// first plane, plane count, count of real sides (the others only bevel player boxes), contents
    pub brushes: Vec<[i32; 4]>,
    pub brush_bounds: Vec<[f64; 6]>,
}

fn array<const N: usize>(bytes: &[u8], base: usize, head: &Value, name: &str) -> Result<Vec<[[u8; 4]; N]>, String> {
    let desc = &head["arrays"][name];
    let (ofs, count) = (desc["ofs"].as_u64(), desc["count"].as_u64());
    let (Some(ofs), Some(count)) = (ofs, count) else { return Err(format!("map: no {name}")) };
    let start = base + ofs as usize;
    let data = bytes.get(start..start + count as usize * 4).ok_or_else(|| format!("map: {name} is cut short"))?;
    Ok(data.as_chunks::<4>().0.as_chunks::<N>().0.to_vec())
}

pub fn parse_map(bytes: &[u8]) -> Result<MapData, String> {
    if bytes.len() < 8 || &bytes[..4] != b"DSMP" {
        return Err("map: unknown file".into());
    }
    let len = u32::from_le_bytes([bytes[4], bytes[5], bytes[6], bytes[7]]) as usize;
    let header = bytes.get(8..8 + len).ok_or("map: the header is cut short")?;
    let head: Value = serde_json::from_slice(header).map_err(|e| format!("map: {e}"))?;
    let base = (8 + len).div_ceil(4) * 4;
    let floats = |raw: [u8; 4]| f64::from(f32::from_le_bytes(raw));
    let vec3 = |v: &Value| [0, 1, 2].map(|i| v[i].as_f64().unwrap_or(0.0));
    let entities = head["entities"].as_array().ok_or("map: no entities")?;
    let models = head["models"].as_array().ok_or("map: no models")?;
    Ok(MapData {
        entities: entities
            .iter()
            .map(|e| {
                let keys = e.as_object().into_iter().flatten();
                Entity(keys.map(|(k, v)| (k.clone(), v.as_str().map_or_else(|| v.to_string(), str::to_owned))).collect())
            })
            .collect(),
        models: models
            .iter()
            .map(|m| Model {
                mins: vec3(&m["mins"]),
                maxs: vec3(&m["maxs"]),
                firstbrush: m["firstbrush"].as_u64().unwrap_or(0) as usize,
                numbrushes: m["numbrushes"].as_u64().unwrap_or(0) as usize,
            })
            .collect(),
        planes: array::<4>(bytes, base, &head, "planes")?.into_iter().map(|p| p.map(floats)).collect(),
        brushes: array::<4>(bytes, base, &head, "brushes")?.into_iter().map(|b| b.map(i32::from_le_bytes)).collect(),
        brush_bounds: array::<6>(bytes, base, &head, "brushBounds")?.into_iter().map(|b| b.map(floats)).collect(),
    })
}
