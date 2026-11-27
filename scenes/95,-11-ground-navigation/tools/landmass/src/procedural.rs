use landmass::{
    AnimationLink, AnimationLinkId, Archipelago, ArchipelagoOptions, FromAgentRadius, Island,
    NavigationMesh, PathStep, PermittedAnimationLinks, Transform, XYZ,
};
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, error::Error, fs, path::Path, sync::Arc, time::Instant};

use super::{Mesh, Point, polygon_area, snap_distance, to_landmass, to_sdk, within_snap};

#[derive(Deserialize)]
struct Fixture {
    rounds: Vec<Round>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Round {
    seed: usize,
    profile: String,
    radius: f32,
    mesh: Mesh,
    shelf: Mesh,
    rooms: Vec<Room>,
    portals: Vec<Portal>,
    start: Point,
    goal: Point,
    isolated: Point,
    gate_portal: String,
}

#[derive(Deserialize)]
struct Room {
    deck: usize,
    translation: Point,
    rotation: f32,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Portal {
    id: String,
    from: Point,
    to: Point,
    waypoints: Vec<Point>,
    cost: f32,
    two_way: bool,
}

#[derive(Serialize)]
struct Route {
    points: Vec<Point>,
    portals: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Row {
    seed: usize,
    profile: String,
    build_ms: f64,
    close_to_route_ms: f64,
    gate_portal: String,
    open: Route,
    closed: Route,
    removed_unreachable: bool,
    restored: Route,
}

fn edge([x, y, z]: Point) -> (landmass::Vec3, landmass::Vec3) {
    (to_landmass([x - 0.03, y, z]), to_landmass([x + 0.03, y, z]))
}

fn route(
    world: &Archipelago<XYZ>,
    by_link: &HashMap<AnimationLinkId, &Portal>,
    start: Point,
    goal: Point,
) -> Option<Route> {
    let snap = snap_distance();
    let from = world.sample_point(to_landmass(start), &snap).ok()?;
    let to = world.sample_point(to_landmass(goal), &snap).ok()?;
    if !within_snap(from.point(), to_landmass(start)) || !within_snap(to.point(), to_landmass(goal))
    {
        return None;
    }
    let path = world
        .find_path(&from, &to, &HashMap::new(), PermittedAnimationLinks::All)
        .ok()?;
    let mut route = Route {
        points: vec![to_sdk(from.point())],
        portals: Vec::new(),
    };
    for step in path {
        match step {
            PathStep::Waypoint(point) => route.points.push(to_sdk(point)),
            PathStep::AnimationLink {
                start_point,
                end_point,
                link_id,
            } => {
                let portal = by_link.get(&link_id)?;
                let start = to_sdk(start_point);
                route.points.push(start);
                if (start[1] - portal.from[1]).abs() <= 0.05 {
                    route.points.extend(portal.waypoints.iter().copied());
                } else if portal.two_way {
                    route.points.extend(portal.waypoints.iter().rev().copied());
                } else {
                    return None;
                }
                route.points.push(to_sdk(end_point));
                route.portals.push(portal.id.clone());
            }
        }
    }
    within_snap(to_landmass(*route.points.last()?), to_landmass(goal)).then_some(route)
}

fn validated(mesh: Mesh) -> Result<Arc<landmass::ValidNavigationMesh<XYZ>>, Box<dyn Error>> {
    let vertices: Vec<_> = mesh.vertices.into_iter().map(to_landmass).collect();
    let mut polygons = mesh.polygons;
    for polygon in &mut polygons {
        if polygon_area(&vertices, polygon)? < 0.0 {
            polygon.reverse();
        }
    }
    Ok(Arc::new(
        NavigationMesh {
            vertices,
            polygon_type_indices: vec![0; polygons.len()],
            polygons,
            height_mesh: None,
        }
        .validate()
        .map_err(|error| format!("landmass rejected an island mesh: {error:?}"))?,
    ))
}

fn run(round: Round) -> Result<Row, Box<dyn Error>> {
    let setup = Instant::now();
    let mesh = validated(round.mesh)?;
    let mut world = Archipelago::new(ArchipelagoOptions::from_agent_radius(round.radius));
    let transform = |room: &Room| Transform {
        translation: to_landmass(room.translation),
        rotation: room.rotation,
    };
    world.add_island(Island::new(
        Transform {
            translation: landmass::Vec3::ZERO,
            rotation: 0.0,
        },
        validated(round.shelf)?,
    ));
    let mut middle = None;
    for room in &round.rooms {
        let id = world.add_island(Island::new(transform(room), mesh.clone()));
        if room.deck == 1 {
            middle = Some((id, room));
        }
    }
    let mut links = HashMap::new();
    let mut gate = None;
    for portal in &round.portals {
        let id = world.add_animation_link(AnimationLink {
            start_edge: edge(portal.from),
            end_edge: edge(portal.to),
            kind: 0,
            cost: portal.cost,
            bidirectional: portal.two_way,
        });
        links.insert(id, portal);
        if portal.id == round.gate_portal {
            gate = Some(id);
        }
    }
    world.update(0.0);
    let build_ms = setup.elapsed().as_secs_f64() * 1000.0;
    let open = route(&world, &links, round.start, round.goal).ok_or("No open island route")?;
    let shelf = to_landmass(round.isolated);
    let on_shelf = world
        .sample_point(shelf, &snap_distance())
        .map_err(|_| "Shelf did not sample")?;
    if !within_snap(on_shelf.point(), shelf) {
        return Err("Landmass sampled a different floor for the disconnected shelf".into());
    }
    if route(&world, &links, round.start, round.isolated).is_some() {
        return Err("Landmass reached the disconnected shelf".into());
    }
    let gate = gate.ok_or("Missing island test gate")?;
    let began = Instant::now();
    world.remove_animation_link(gate);
    links.remove(&gate);
    world.update(0.0);
    let closed = route(&world, &links, round.start, round.goal).ok_or("No closed island route")?;
    let close_to_route_ms = began.elapsed().as_secs_f64() * 1000.0;
    let (middle_id, middle_room) = middle.ok_or("Missing middle island")?;
    world.remove_island(middle_id);
    world.update(0.0);
    let removed_unreachable = route(&world, &links, round.start, round.goal).is_none();
    if !removed_unreachable {
        return Err("Landmass crossed a removed middle island".into());
    }
    world.add_island(Island::new(transform(middle_room), mesh));
    world.update(0.0);
    let restored =
        route(&world, &links, round.start, round.goal).ok_or("No route after restoring island")?;
    Ok(Row {
        seed: round.seed,
        profile: round.profile,
        build_ms,
        close_to_route_ms,
        gate_portal: round.gate_portal,
        open,
        closed,
        removed_unreachable,
        restored,
    })
}

pub fn compare(fixture: &Path, result: &Path) -> Result<(), Box<dyn Error>> {
    let input: Fixture = serde_json::from_slice(&fs::read(fixture)?)?;
    let mut rows = Vec::new();
    for round in input.rounds {
        let seed = round.seed;
        let profile = round.profile.clone();
        rows.push(run(round).map_err(|error| format!("seed {seed} ({profile}): {error}"))?);
    }
    fs::write(result, serde_json::to_vec_pretty(&rows)?)?;
    Ok(())
}
