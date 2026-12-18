using System;
using System.IO;
using UnityEngine;

public static class RoundFixtureRunner
{
    [Serializable]
    private sealed class FixtureSet { public Fixture[] cases; }

    [Serializable]
    private sealed class Fixture
    {
        public string id, kind, normal;
        public float[] a, b, feet;
        public float radius, moverRadius, moverHeight, depth;
    }

    public static void Run()
    {
        var path = Environment.GetEnvironmentVariable("BOX3D_ROUND_FIXTURES");
        var fixtures = JsonUtility.FromJson<FixtureSet>(File.ReadAllText(path));
        var failures = 0;
        foreach (var fixture in fixtures.cases)
        {
            var obstacleObject = new GameObject("Obstacle");
            var moverObject = new GameObject("Mover");
            try
            {
                Vector3 a = Vector(fixture.a), b = Vector(fixture.b);
                Vector3 feet = Vector(fixture.feet);
                obstacleObject.transform.position = (a + b) / 2;
                Collider obstacle;
                if (fixture.kind == "sphere")
                {
                    var sphere = obstacleObject.AddComponent<SphereCollider>();
                    sphere.radius = fixture.radius;
                    obstacle = sphere;
                }
                else
                {
                    obstacleObject.transform.rotation = Quaternion.FromToRotation(Vector3.up, b - a);
                    var capsule = obstacleObject.AddComponent<CapsuleCollider>();
                    capsule.radius = fixture.radius;
                    capsule.height = Vector3.Distance(a, b) + 2 * fixture.radius;
                    obstacle = capsule;
                }
                var mover = moverObject.AddComponent<CapsuleCollider>();
                mover.radius = fixture.moverRadius;
                mover.height = fixture.moverHeight;
                mover.center = Vector3.up * (fixture.moverHeight / 2);
                bool overlap = Physics.ComputePenetration(mover, feet, Quaternion.identity,
                    obstacle, obstacle.transform.position, obstacle.transform.rotation, out var direction, out var depth);
                float residual = 0;
                if (overlap)
                {
                    var corrected = feet + (depth + 0.0001f) * direction;
                    if (Physics.ComputePenetration(mover, corrected, Quaternion.identity,
                        obstacle, obstacle.transform.position, obstacle.transform.rotation, out _, out var remaining))
                        residual = remaining;
                }
                else
                {
                    depth = 0;
                    direction = Vector3.zero;
                }
                bool normalOk = fixture.normal switch
                {
                    "none" => !overlap,
                    "negativeX" => direction.x < -0.99f,
                    "horizontal" => Math.Abs(direction.y) < 0.01f,
                    "alongZ" => Math.Abs(direction.z) > 0.99f,
                    _ => false
                };
                bool pass = Math.Abs(depth - fixture.depth) <= 0.005f && residual <= 0.001f && normalOk;
                if (!pass) failures++;
                Debug.Log($"[box3d-round-physx] {fixture.id} {(pass ? "pass" : "FAIL")} depth={depth:F6} normal={direction:F6} residual={residual:F6}");
            }
            finally
            {
                UnityEngine.Object.DestroyImmediate(obstacleObject);
                UnityEngine.Object.DestroyImmediate(moverObject);
            }
        }
        if (failures > 0) throw new Exception($"{failures} PhysX fixtures failed");
    }

    private static Vector3 Vector(float[] values) => new(values[0], values[1], values[2]);
}
