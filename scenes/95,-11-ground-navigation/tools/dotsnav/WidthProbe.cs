using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using DotsNav.Navmesh.Data;
using DotsNav.PathFinding;
using DotsNav.PathFinding.Data;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;
using UnityEngine;

namespace GroundNavigation
{
    public static unsafe class WidthProbe
    {
        [Serializable] sealed class Input { public float[] bounds, island; public Step[] steps; }
        [Serializable] sealed class Step { public float width; public float[] leaf, start, goal, radii; }
        [Serializable] sealed class Output
        {
            public string unity;
            public int trials = 20;
            public List<Row> rows = new List<Row>();
        }
        [Serializable] sealed class Row
        {
            public int step, vertices;
            public float width, radius;
            public double updateP95Ms, queryP95Ms;
            public string state;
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
            using var world = new World("DotsNav width probe");
            var entityManager = world.EntityManager;
            var obstacle = entityManager.CreateEntity();
            var leaf = entityManager.CreateEntity();
            var buffers = entityManager.CreateEntity(typeof(PathSegmentElement), typeof(TriangleElement));
            var edits = new List<double>[input.steps.Length];
            var queries = new List<double>[input.steps.Length * input.steps[0].radii.Length];
            for (var i = 0; i < edits.Length; i++) edits[i] = new List<double>();
            for (var i = 0; i < queries.Length; i++) queries[i] = new List<double>();
            for (var trial = 0; trial <= output.trials; trial++)
                RunTrial(input, size, origin, entityManager, obstacle, leaf, buffers, trial > 0, edits, queries, output.rows);
            for (var i = 0; i < output.rows.Count; i++)
            {
                var row = output.rows[i];
                row.updateP95Ms = P95(edits[row.step]);
                row.queryP95Ms = P95(queries[i]);
            }
            File.WriteAllText(args[Array.IndexOf(args, "-widthOutput") + 1], JsonUtility.ToJson(output, true));
        }

        static void RunTrial(Input input, float2 size, float2 origin, EntityManager entityManager, Entity obstacle, Entity leaf,
            Entity buffers, bool measure, List<double>[] editTimes, List<double>[] queryTimes, List<Row> rows)
        {
            var startEdit = Stopwatch.GetTimestamp();
            var mesh = new DotsNav.Navmesh.Navmesh(new NavmeshComponent(size, 128));
            var finder = new PathFinderInstance(Allocator.Persistent);
            using var removals = new NativeParallelMultiHashMap<Entity, Entity>(1, Allocator.Temp);
            try
            {
                var islandPolygon = Polygon(input.island, origin);
                fixed (float2* vertices = islandPolygon)
                {
                    var insert = new DotsNav.Navmesh.Navmesh.Insertion(obstacle, float4x4.identity, vertices, islandPolygon.Length);
                    mesh.Load(Items(insert), float4x4.identity);
                }
                for (var index = 0; index < input.steps.Length; index++)
                {
                    if (index > 0) startEdit = Stopwatch.GetTimestamp();
                    var step = input.steps[index];
                    var leafPolygon = Polygon(step.leaf, origin);
                    fixed (float2* vertices = leafPolygon)
                    {
                        var insert = new DotsNav.Navmesh.Navmesh.Insertion(leaf, float4x4.identity, vertices, leafPolygon.Length);
                        // Keep the triangulation across edits and across both agent radii.
                        mesh.Update(Items(insert), removals.GetValuesForKey(leaf), float4x4.identity);
                    }
                    if (measure) editTimes[index].Add(ElapsedMs(startEdit));
                    if (index == 0) removals.Add(leaf, leaf);
                    var buffer = entityManager.GetBuffer<PathSegmentElement>(buffers);
                    for (var profile = 0; profile < step.radii.Length; profile++)
                    {
                        var radius = step.radii[profile];
                        var startQuery = Stopwatch.GetTimestamp();
                        buffer.Clear();
                        var start = new float2(step.start[0], step.start[1]) - origin;
                        var goal = new float2(step.goal[0], step.goal[1]) - origin;
                        var state = finder.FindPath(start, goal, radius, buffer, entityManager.GetBuffer<TriangleElement>(buffers), &mesh, out _);
                        if (measure)
                        {
                            queryTimes[index * step.radii.Length + profile].Add(ElapsedMs(startQuery));
                            continue;
                        }
                        var row = new Row { step = index, width = step.width, radius = radius, state = state.ToString(), vertices = mesh.Vertices };
                        foreach (var segment in buffer)
                            row.segments.Add(new Segment { from = Pair(segment.From + origin), to = Pair(segment.To + origin), corner = Pair(segment.Corner + origin) });
                        rows.Add(row);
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
        static double P95(List<double> values)
        {
            values.Sort();
            return values[(int)Math.Ceiling(values.Count * .95) - 1];
        }

        static IEnumerator<T> Items<T>(T item) { yield return item; }
        static float[] Pair(float2 p) => new[] { p.x, p.y };
        static float2[] Polygon(float[] r, float2 origin) => new[] {
            new float2(r[0], r[1]) - origin, new float2(r[2], r[1]) - origin,
            new float2(r[2], r[3]) - origin, new float2(r[0], r[3]) - origin,
            new float2(r[0], r[1]) - origin
        };
    }
}
