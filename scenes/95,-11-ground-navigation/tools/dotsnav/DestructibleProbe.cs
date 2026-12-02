using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using DotsNav.Navmesh.Data;
using DotsNav.PathFinding;
using DotsNav.PathFinding.Data;
using Unity.Collections;
using Unity.Collections.LowLevel.Unsafe;
using Unity.Entities;
using Unity.Mathematics;
using UnityEngine;

namespace GroundNavigation
{
    public static unsafe class DestructibleProbe
    {
        [Serializable] sealed class Input { public float[] bounds; public Step[] steps; }
        [Serializable] sealed class Hole { public string id; public float[] vertices; }
        [Serializable] sealed class Step { public string id; public Hole[] holes; public float[] start, goal, radii; }
        [Serializable] sealed class Output
        {
            public string unity;
            public int trials = 20;
            public List<Row> rows = new List<Row>();
        }
        [Serializable] sealed class Row
        {
            public string id, state;
            public int vertices, inserted, removed;
            public float radius;
            public double updateP95Ms, queryP95Ms;
            public List<double> updateMs = new List<double>(), queryMs = new List<double>();
            public List<Segment> segments = new List<Segment>();
        }
        [Serializable] sealed class Segment { public float[] corner, from, to; }

        public static void Run()
        {
            var args = Environment.GetCommandLineArgs();
            var input = JsonUtility.FromJson<Input>(File.ReadAllText(args[Array.IndexOf(args, "-widthInput") + 1]));
            var output = new Output { unity = Application.unityVersion };
            var size = new float2(input.bounds[2] - input.bounds[0], input.bounds[3] - input.bounds[1]);
            var origin = new float2(input.bounds[0], input.bounds[1]) + size / 2;
            using var world = new World("DotsNav destructible bridge probe");
            var entities = world.EntityManager;
            var buffers = entities.CreateEntity(typeof(PathSegmentElement), typeof(TriangleElement));
            var ids = input.steps.SelectMany(step => step.holes).Select(hole => hole.id).Distinct()
                .ToDictionary(id => id, id => entities.CreateEntity());
            for (var trial = 0; trial <= output.trials; trial++)
                RunTrial(input, output, size, origin, entities, buffers, ids, trial == 0);
            foreach (var row in output.rows)
            {
                row.updateP95Ms = P95(row.updateMs);
                row.queryP95Ms = P95(row.queryMs);
            }
            File.WriteAllText(args[Array.IndexOf(args, "-widthOutput") + 1], JsonUtility.ToJson(output, true));
        }

        static void RunTrial(Input input, Output output, float2 size, float2 origin, EntityManager entities,
            Entity buffers, Dictionary<string, Entity> ids, bool warmup)
        {
            var timer = Stopwatch.GetTimestamp();
            var mesh = new DotsNav.Navmesh.Navmesh(new NavmeshComponent(size, 128));
            var finder = new PathFinderInstance(Allocator.Persistent);
            var active = new HashSet<string>();
            var rowIndex = 0;
            try
            {
                foreach (var step in input.steps)
                {
                    var now = Stopwatch.GetTimestamp();
                    var next = step.holes.Select(hole => hole.id).ToHashSet();
                    var stale = active.Where(id => !next.Contains(id)).ToArray();
                    var fresh = step.holes.Where(hole => !active.Contains(hole.id)).ToArray();
                    using var removals = new NativeParallelMultiHashMap<Entity, Entity>(Math.Max(1, stale.Length), Allocator.Temp);
                    foreach (var id in stale) removals.Add(buffers, ids[id]);
                    var rings = new NativeArray<float2>[fresh.Length];
                    try
                    {
                        var insertions = new List<DotsNav.Navmesh.Navmesh.Insertion>();
                        for (var i = 0; i < fresh.Length; i++)
                        {
                            var inputRing = fresh[i].vertices;
                            var sizeWithoutClosingPoint = inputRing.Length / 2;
                            rings[i] = new NativeArray<float2>(sizeWithoutClosingPoint + 1, Allocator.Temp);
                            for (var j = 0; j < sizeWithoutClosingPoint; j++)
                                rings[i][j] = new float2(inputRing[2 * j], inputRing[2 * j + 1]) - origin;
                            rings[i][sizeWithoutClosingPoint] = rings[i][0];
                            insertions.Add(new DotsNav.Navmesh.Navmesh.Insertion(ids[fresh[i].id], float4x4.identity,
                                (float2*)NativeArrayUnsafeUtility.GetUnsafeReadOnlyPtr(rings[i]), rings[i].Length));
                        }
                        mesh.Update(insertions.GetEnumerator(), removals.GetValuesForKey(buffers), float4x4.identity);
                    }
                    finally
                    {
                        foreach (var ring in rings)
                            if (ring.IsCreated) ring.Dispose();
                    }
                    var update = ElapsedMs(active.Count == 0 && rowIndex == 0 ? timer : now);
                    active = next;
                    var path = entities.GetBuffer<PathSegmentElement>(buffers);
                    var triangles = entities.GetBuffer<TriangleElement>(buffers);
                    foreach (var radius in step.radii)
                    {
                        var queryStart = Stopwatch.GetTimestamp();
                        path.Clear();
                        triangles.Clear();
                        var from = new float2(step.start[0], step.start[1]) - origin;
                        var to = new float2(step.goal[0], step.goal[1]) - origin;
                        var state = finder.FindPath(from, to, radius + .0001f, path, triangles, &mesh, out _).ToString();
                        var query = ElapsedMs(queryStart);
                        if (warmup)
                        {
                            var row = new Row {
                                id = step.id, radius = radius, state = state, vertices = mesh.Vertices,
                                inserted = fresh.Length, removed = stale.Length
                            };
                            foreach (var segment in path)
                                row.segments.Add(new Segment {
                                    from = Pair(segment.From + origin), to = Pair(segment.To + origin),
                                    corner = Pair(segment.Corner + origin)
                                });
                            output.rows.Add(row);
                        }
                        else
                        {
                            var row = output.rows[rowIndex];
                            if (row.state != state) throw new InvalidOperationException("Inconsistent DotsNav result for " + step.id);
                            row.updateMs.Add(update);
                            row.queryMs.Add(query);
                        }
                        rowIndex++;
                    }
                }
            }
            finally
            {
                finder.Dispose();
                mesh.Dispose();
            }
        }

        static double ElapsedMs(long start) => 1000.0 * (Stopwatch.GetTimestamp() - start) / Stopwatch.Frequency;
        static double P95(List<double> values) => values.OrderBy(value => value).ElementAt((int)Math.Ceiling(values.Count * .95) - 1);
        static float[] Pair(float2 p) => new[] { p.x, p.y };
    }
}
