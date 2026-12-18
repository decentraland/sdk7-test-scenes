use rapier3d_f64::{
    na::{Isometry3, Point3, Vector3},
    parry::{query, shape::SharedShape},
};
use serde::Deserialize;

#[derive(Deserialize)]
struct Fixtures {
    cases: Vec<Fixture>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Fixture {
    id: String,
    kind: String,
    a: [f64; 3],
    b: [f64; 3],
    radius: f64,
    feet: [f64; 3],
    mover_radius: f64,
    mover_height: f64,
    depth: f64,
    normal: String,
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let fixtures: Fixtures = serde_json::from_str(include_str!(concat!(
        "../../../../../../scenes/95,-11-ground-navigation/",
        "src/character-mover/examples/round-fixtures.json"
    )))?;
    let mut failures = 0;
    for case in fixtures.cases {
        let a = Point3::from(case.a);
        let b = Point3::from(case.b);
        let (obstacle, pose) = match case.kind.as_str() {
            "sphere" => (
                SharedShape::ball(case.radius),
                Isometry3::translation(a.x, a.y, a.z),
            ),
            "capsule" => (
                SharedShape::capsule(a, b, case.radius),
                Isometry3::identity(),
            ),
            kind => panic!("Unknown fixture collider {kind}"),
        };
        let start = Isometry3::translation(case.feet[0], case.feet[1], case.feet[2]);
        let mover = SharedShape::capsule(
            Point3::new(0.0, case.mover_radius, 0.0),
            Point3::new(0.0, case.mover_height - case.mover_radius, 0.0),
            case.mover_radius,
        );
        let contact = query::contact(&pose, obstacle.as_ref(), &start, mover.as_ref(), 0.0)?;
        let depth = contact.as_ref().map_or(0.0, |hit| -hit.dist);
        let (direction, residual) = if let Some(hit) = contact {
            let direction = hit.normal1.into_inner();
            let mut corrected = start;
            corrected.translation.vector += (depth.max(0.0) + 1e-4) * direction;
            let residual =
                query::contact(&pose, obstacle.as_ref(), &corrected, mover.as_ref(), 0.0)?
                    .map_or(0.0, |overlap| -overlap.dist);
            (direction, residual)
        } else {
            (Vector3::zeros(), 0.0)
        };
        let normal_ok = match case.normal.as_str() {
            "none" => depth == 0.0,
            "negativeX" => direction.x < -0.99,
            "horizontal" => direction.y.abs() < 0.01,
            "alongZ" => direction.z.abs() > 0.99,
            _ => false,
        };
        let pass = (depth - case.depth).abs() <= 0.005 && residual <= 0.001 && normal_ok;
        println!(
            "{} {} depth={depth:.6} normal={:?} residual={residual:.6}",
            case.id,
            if pass { "pass" } else { "FAIL" },
            direction.as_slice()
        );
        failures += usize::from(!pass);
    }
    if failures > 0 {
        return Err(format!("{failures} Rapier fixtures failed").into());
    }
    Ok(())
}
