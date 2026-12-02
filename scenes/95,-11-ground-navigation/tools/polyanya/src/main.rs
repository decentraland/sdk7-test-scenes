use std::{env, error::Error, fs, hint::black_box, io, time::Instant};

use glam::Vec2;
use polyanya::{Mesh, Trimesh};
use serde::{Deserialize, Serialize};

type Point = [f32; 3];

#[derive(Deserialize)]
struct Fixture {
    vertices: Vec<Point>,
    triangles: Vec<[usize; 3]>,
    queries: Vec<Query>,
}

#[derive(Deserialize)]
struct Query {
    id: String,
    start: Point,
    goal: Point,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ResultRow {
    id: String,
    points: Option<Vec<Point>>,
    path_length: Option<f32>,
    #[serde(rename = "p95Ms")]
    p95_ms: f64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Report {
    build_ms: f64,
    rows: Vec<ResultRow>,
}

fn point([x, _, z]: Point) -> Vec2 {
    Vec2::new(x, -z)
}

fn main() -> Result<(), Box<dyn Error>> {
    let args: Vec<_> = env::args_os().skip(1).collect();
    let [fixture_path, output_path] = args.as_slice() else {
        return Err("expected <fixture.json> <report.json>".into());
    };
    let fixture: Fixture = serde_json::from_slice(&fs::read(fixture_path)?)?;
    let started = Instant::now();
    let mesh = Mesh::try_from(Trimesh {
        vertices: fixture.vertices.into_iter().map(point).collect(),
        triangles: fixture.triangles,
    })
    .map_err(|error| io::Error::other(format!("Polyanya rejected the room mesh: {error:?}")))?;
    let build_ms = started.elapsed().as_secs_f64() * 1000.0;
    let mut rows = Vec::new();
    for query in fixture.queries {
        let from = point(query.start);
        let to = point(query.goal);
        for _ in 0..24 {
            black_box(mesh.path(from, to));
        }
        let mut elapsed = [0.0; 128];
        for sample in &mut elapsed {
            let began = Instant::now();
            black_box(mesh.path(from, to));
            *sample = began.elapsed().as_secs_f64() * 1000.0;
        }
        elapsed.sort_by(f64::total_cmp);
        let path = mesh.path(from, to);
        let path_length = path.as_ref().map(|route| route.length);
        let points = path.map(|route| {
            std::iter::once(query.start)
                .chain(route.path.into_iter().map(|p| [p.x, 0.0, -p.y]))
                .collect()
        });
        rows.push(ResultRow {
            id: query.id,
            points,
            path_length,
            p95_ms: elapsed[(elapsed.len() * 95).div_ceil(100) - 1],
        });
    }
    fs::write(
        output_path,
        serde_json::to_vec_pretty(&Report { build_ms, rows })?,
    )?;
    Ok(())
}
