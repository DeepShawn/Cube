import SwiftUI
import simd

private typealias Vec = SIMD3<Double>
private let lens = 3.15

private func vectors(_ coordinates: [Double]) -> [Vec] {
    stride(from: 0, to: coordinates.count, by: 3).map { Vec(coordinates[$0], coordinates[$0 + 1], coordinates[$0 + 2]) }
}

struct PuzzleMesh: Decodable {
    fileprivate struct Tile {
        let id: Int
        let points: [Vec]
        let normal: Vec
        let center: Vec
        let anchor: Vec
        let pick: Int
        let group: Int
        let fill: Color?
        let move: String
        let label: String

        init(_ id: Int, _ points: [Vec], _ normal: Vec, anchor: Vec? = nil, pick: Int? = nil,
             group: Int = -1, fill: Color? = nil, move: String = "", label: String = "") {
            self.id = id
            self.points = points
            self.normal = normal
            center = points.reduce(.zero, +) / Double(points.count)
            self.anchor = anchor ?? center
            self.pick = pick ?? id
            self.group = group
            self.fill = fill
            self.move = move
            self.label = label
        }
    }

    private struct Support: Decodable {
        let slot: Int
        let normal: [Double]
        let points: [Double]
    }

    fileprivate struct Drive: Decodable {
        let axis: [Double]
        let angle: Double
        let pivot: [Double]
        let drift: [Double]
        let phase: Int

        func transform(_ progress: Double) -> RigidTransform {
            let shift = phase == 2 ? progress : phase == 1 ? min(clamp(progress / 0.22), clamp((1 - progress) / 0.22)) : 0
            let amount = phase == 1 ? clamp((progress - 0.18) / 0.64) : progress
            return RigidTransform(rotation: simd_quatd(angle: angle * amount, axis: vectors(axis)[0]),
                                  pivot: vectors(pivot)[0], offset: vectors(drift)[0] * shift)
        }
    }

    fileprivate let tiles: [Tile]
    fileprivate let normals: [Vec]
    fileprivate let drives: [Drive]
    fileprivate let hasAnchors: Bool
    fileprivate let plates: Int
    let kind: String?

    var hasSolidSurfaces: Bool { tiles.count > plates || tiles.contains { $0.fill != nil } }
    var hasPartMotion: Bool { drives.contains { abs($0.angle) > 0 || $0.drift.contains { $0 != 0 } } }

    private enum CodingKeys: CodingKey {
        case polygons, normals, faceOf, touch, anchors, picks, groups, fills, tags, supports, transforms, kind
    }

    init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        let polygons = try values.decode([[Double]].self, forKey: .polygons)
        let directions = try values.decode([[Double]].self, forKey: .normals).flatMap(vectors)
        let faces = try values.decode([Int].self, forKey: .faceOf)
        let anchors = try values.decodeIfPresent([[Double]].self, forKey: .anchors)?.flatMap(vectors) ?? []
        let touch = try values.decode([String].self, forKey: .touch)
        let picks = try values.decodeIfPresent([Int].self, forKey: .picks) ?? []
        let groups = try values.decodeIfPresent([Int].self, forKey: .groups) ?? []
        let fills = try values.decodeIfPresent([String?].self, forKey: .fills) ?? []
        let tags = try values.decodeIfPresent([String].self, forKey: .tags) ?? []
        let supports = try values.decodeIfPresent([Support].self, forKey: .supports) ?? []
        drives = try values.decodeIfPresent([Drive].self, forKey: .transforms) ?? []
        kind = try values.decodeIfPresent(String.self, forKey: .kind)
        normals = directions
        hasAnchors = !anchors.isEmpty
        plates = polygons.count
        var partSurfaces: [Tile] = []
        partSurfaces.reserveCapacity(polygons.count + supports.count)
        for (i, points) in polygons.enumerated() {
            let anchor = anchors.indices.contains(i) ? anchors[i] : nil
            let pick = picks.indices.contains(i) ? picks[i] : i
            let group = groups.indices.contains(i) ? groups[i] : -1
            let fill = fills.indices.contains(i) ? fills[i].map(hexColor) : nil
            partSurfaces.append(Tile(i, vectors(points), directions[faces[i]], anchor: anchor, pick: pick,
                                     group: group, fill: fill, move: touch[i], label: tags.indices.contains(i) ? tags[i] : ""))
        }
        for support in supports {
            partSurfaces.append(Tile(-1, vectors(support.points), vectors(support.normal)[0],
                                     anchor: partSurfaces[support.slot].anchor, fill: rgb(0x293849)))
        }
        tiles = partSurfaces
    }

    fileprivate func focus(_ face: Int) -> Vec? {
        if kind == "clock" { return Vec(0, 0, face == 0 ? 1 : -1) }
        if kind == "sq1" { return Vec(0, face == 0 ? 1 : -1, 0) }
        return normals.indices.contains(face) ? normals[face] : nil
    }
}

private func clamp(_ t: Double) -> Double { min(1, max(0, t)) }

private struct RigidTransform {
    let rotation: simd_quatd
    var pivot: Vec = .zero
    var offset: Vec = .zero

    func point(_ v: Vec) -> Vec { rotation.act(v - pivot) + pivot + offset }
}

private struct Pose {
    var yaw = 0.56
    var pitch = 0.39
    var zoom = 1.0

    func shifted(_ offset: CGSize) -> Pose {
        Pose(yaw: yaw - offset.width * 0.011, pitch: min(1.54, max(-1.54, pitch + offset.height * 0.011)), zoom: zoom)
    }
}

private struct ProjectedTile {
    let tile: PuzzleMesh.Tile
    let points: [CGPoint]
    let center: CGPoint
    let light: Double
    let depth: Double
    let distance: Double
    let plane: Vec
    let path: Path

    func ray(_ sample: CGPoint, origin: CGPoint, scale: Double) -> Double {
        let x = (sample.x - origin.x) / scale
        let y = (sample.y - origin.y) / scale
        return distance / (plane.x - x * plane.y - y * plane.z)
    }
}

private func polygon(_ points: [CGPoint]) -> Path {
    Path { path in
        guard let first = points.first else { return }
        path.move(to: first)
        path.addLines(Array(points.dropFirst()))
        path.closeSubpath()
    }
}

private func overlap(_ a: ProjectedTile, _ b: ProjectedTile, _ middle: CGPoint) -> CGPoint? {
    if a.path.contains(middle) && b.path.contains(middle) { return middle }
    if let p = a.points.first(where: { b.path.contains($0) }) { return p }
    if let p = b.points.first(where: { a.path.contains($0) }) { return p }
    for (i, p) in a.points.enumerated() {
        let next = a.points[(i + 1) % a.points.count]
        let dx = next.x - p.x, dy = next.y - p.y
        for (j, q) in b.points.enumerated() {
            let other = b.points[(j + 1) % b.points.count]
            let ex = other.x - q.x, ey = other.y - q.y
            let denominator = dx * ey - dy * ex
            if abs(denominator) < 1e-9 { continue }
            let s = ((q.x - p.x) * ey - (q.y - p.y) * ex) / denominator
            let t = ((q.x - p.x) * dy - (q.y - p.y) * dx) / denominator
            if s > 1e-6 && s < 1 - 1e-6 && t > 1e-6 && t < 1 - 1e-6 {
                return CGPoint(x: p.x + s * dx, y: p.y + s * dy)
            }
        }
    }
    return nil
}

private func surfaceOrder(_ surfaces: [ProjectedTile], origin: CGPoint, scale: Double) -> [ProjectedTile] {
    guard scale > 0 else { return [] }
    let sorted = surfaces.sorted { $0.depth < $1.depth }
    let bounds = sorted.map { $0.path.boundingRect }
    let dense = sorted.count > 2200
    let step = scale / (dense ? 10 : 5)
    let margin = scale * 0.00025
    var bins: [Int: [Int]] = [:]
    var behind = Array(repeating: [Int](), count: sorted.count)
    var marks = Array(repeating: -1, count: sorted.count)
    func large(_ box: CGRect) -> Bool { box.width * box.height > scale * scale * 0.025 }
    func order(_ i: Int, _ j: Int) {
        if marks[j] == i { return }
        marks[j] = i
        let area = bounds[i].intersection(bounds[j])
        guard area.width > margin, area.height > margin,
              let sample = overlap(sorted[i], sorted[j], CGPoint(x: area.midX, y: area.midY)) else { return }
        let a = sorted[i].ray(sample, origin: origin, scale: scale)
        let b = sorted[j].ray(sample, origin: origin, scale: scale)
        if a <= 0 || b <= 0 { return }
        if a > b + 0.000002 { behind[j].append(i) }
        else if b > a + 0.000002 { behind[i].append(j) }
    }
    func cells(_ box: CGRect, _ visit: (Int) -> Void) {
        let left = Int(floor((box.minX - origin.x) / step)), right = Int(floor((box.maxX - origin.x) / step))
        let top = Int(floor((box.minY - origin.y) / step)), bottom = Int(floor((box.maxY - origin.y) / step))
        for x in left...right { for y in top...bottom { visit(x * 1024 + y) } }
    }
    for (i, box) in bounds.enumerated() where !dense || large(box) {
        cells(box) { cell in
            for j in bins[cell] ?? [] { order(i,j) }
            bins[cell, default: []].append(i)
        }
    }
    if dense {
        for (i, box) in bounds.enumerated() where !large(box) {
            cells(box) { cell in for j in bins[cell] ?? [] { order(i,j) } }
        }
    }
    var result: [ProjectedTile] = []
    var done = Array(repeating: false, count: sorted.count)
    func visit(_ i: Int) {
        if done[i] { return }
        done[i] = true
        for j in behind[i] { visit(j) }
        result.append(sorted[i])
    }
    for i in sorted.indices { visit(i) }
    return result
}

private struct Projection {
    let right: Vec, down: Vec, front: Vec
    let scale: Double
    let origin: CGPoint

    init(_ pose: Pose, _ size: CGSize) {
        let cy = cos(pose.yaw), sy = sin(pose.yaw), cp = cos(pose.pitch), sp = sin(pose.pitch)
        right = Vec(cy, 0, -sy)
        down = Vec(sy * sp, -cp, cy * sp)
        front = Vec(sy * cp, sp, cy * cp)
        scale = min(size.width, size.height) * 0.435 * pose.zoom
        origin = CGPoint(x: size.width / 2, y: size.height * 0.475)
    }

    func screen(_ v: Vec) -> CGPoint {
        let k = scale * lens / (lens - simd_dot(v, front))
        return CGPoint(x: origin.x + simd_dot(v, right) * k, y: origin.y + simd_dot(v, down) * k)
    }

    func project(_ tile: PuzzleMesh.Tile, transform: RigidTransform? = nil) -> ProjectedTile? {
        let position = transform?.point(tile.center) ?? tile.center
        let normal = transform?.rotation.act(tile.normal) ?? tile.normal
        let camera = simd_dot(normal, front) * lens
        let distance = camera - simd_dot(normal, position)
        guard distance > lens * 0.001 else { return nil }
        let points = tile.points.map { screen(transform?.point($0) ?? $0) }
        let light = min(1.13, max(0.47, 0.78 + 0.15 * simd_dot(normal, front) - 0.19 * simd_dot(normal, down) - 0.12 * simd_dot(normal, right)))
        let plane = Vec(camera, simd_dot(normal, right), simd_dot(normal, down))
        return ProjectedTile(tile: tile, points: points, center: screen(position), light: light, depth: simd_dot(position, front),
                             distance: distance, plane: plane, path: polygon(points))
    }

    func visible(_ mesh: PuzzleMesh, motion: TurnMotion?, progress: Double) -> [ProjectedTile] {
        let splitShell = mesh.kind == nil && !mesh.hasAnchors && mesh.tiles.count == mesh.plates
        var projected: [ProjectedTile] = []
        if !mesh.drives.isEmpty {
            let groups = mesh.drives.map { $0.transform(progress) }
            projected = mesh.tiles.compactMap { tile in
                project(tile, transform: groups.indices.contains(tile.group) ? groups[tile.group] : nil)
            }
        } else if let motion, let axis = motion.axis.map(vectors)?.first, let angle = motion.angle,
                  let low = motion.low, let high = motion.high, progress > 0 {
            let rotate = RigidTransform(rotation: simd_quatd(angle: angle * progress, axis: axis))
            var slabs: [[ProjectedTile]] = [[], [], []]
            var lower = -Double.infinity
            var upper = Double.infinity
            func add(_ tile: PuzzleMesh.Tile, to slab: Int, transform: RigidTransform? = nil) {
                guard let visible = project(tile, transform: transform) else { return }
                if splitShell { slabs[slab].append(visible) } else { projected.append(visible) }
            }
            for tile in mesh.tiles {
                let depth = simd_dot(tile.anchor, axis)
                let slab = depth < low ? 0 : depth > high ? 2 : 1
                add(tile, to: slab, transform: slab == 1 ? rotate : nil)
            }
            for (i, cut) in (motion.cuts ?? []).enumerated() where !cut.isEmpty && !mesh.hasAnchors {
                let points = vectors(cut), normal = i == 0 ? axis : -axis
                let cutColor = rgb(0x394859)
                let fixed = PuzzleMesh.Tile(-1, points, normal, fill: cutColor)
                if i == 0 { lower = simd_dot(fixed.center, axis) } else { upper = simd_dot(fixed.center, axis) }
                add(fixed, to: i == 0 ? 0 : 2)
                add(.init(-1, points, -normal, fill: cutColor), to: 1, transform: rotate)
            }
            if splitShell {
                // The eye's position along the cut axis orders the convex slabs.
                let eye = simd_dot(front, axis) * lens
                let order = eye >= upper ? [0, 1, 2] : eye <= lower ? [2, 1, 0] : [0, 2, 1]
                return order.flatMap { slabs[$0] }
            }
        } else {
            projected = mesh.tiles.compactMap { project($0) }
        }
        return splitShell ? projected : surfaceOrder(projected, origin: origin, scale: scale)
    }
}

private let darkInk = rgb(0x1f2930)
private let letterColors: [UInt8: Color] = [85:rgb(0xf7f4e5), 82:rgb(0xe45449), 70:rgb(0x46b68b),
    68:rgb(0xf6cb46), 76:rgb(0xf6a350), 66:rgb(0x5688d4)]
private let pictureArt: [Path] = [
    artwork([[CGPoint(x:0,y:76),CGPoint(x:64,y:10),CGPoint(x:100,y:48),CGPoint(x:146,y:0),CGPoint(x:240,y:92),CGPoint(x:300,y:28)],
             [CGPoint(x:0,y:221),CGPoint(x:96,y:114),CGPoint(x:152,y:173),CGPoint(x:202,y:118),CGPoint(x:300,y:213)]]),
    artwork([[CGPoint(x:-20,y:255),CGPoint(x:80,y:155),CGPoint(x:130,y:205),CGPoint(x:235,y:100),CGPoint(x:271,y:136),CGPoint(x:325,y:82)],
             [CGPoint(x:-20,y:168),CGPoint(x:100,y:48),CGPoint(x:157,y:105),CGPoint(x:260,y:2)]]),
    Path { p in
        p.move(to:CGPoint(x:-5,y:240));p.addQuadCurve(to:CGPoint(x:130,y:222),control:CGPoint(x:65,y:166))
        p.addQuadCurve(to:CGPoint(x:310,y:159),control:CGPoint(x:195,y:278))
        p.move(to:CGPoint(x:-10,y:179));p.addQuadCurve(to:CGPoint(x:160,y:129),control:CGPoint(x:85,y:54))
        p.addQuadCurve(to:CGPoint(x:312,y:44),control:CGPoint(x:235,y:204))
    },
    artwork([[CGPoint(x:-10,y:220),CGPoint(x:99,y:88),CGPoint(x:153,y:160),CGPoint(x:204,y:77),CGPoint(x:315,y:205)],
             [CGPoint(x:0,y:273),CGPoint(x:86,y:186),CGPoint(x:144,y:236),CGPoint(x:228,y:155),CGPoint(x:309,y:236)]]),
    Path { p in
        p.move(to:CGPoint(x:-4,y:247));p.addCurve(to:CGPoint(x:154,y:41),control1:CGPoint(x:79,y:247),control2:CGPoint(x:143,y:147))
        p.addCurve(to:CGPoint(x:147,y:193),control1:CGPoint(x:251,y:87),control2:CGPoint(x:211,y:181))
        p.addQuadCurve(to:CGPoint(x:-4,y:247),control:CGPoint(x:85,y:219));p.move(to:CGPoint(x:28,y:129));p.addLine(to:CGPoint(x:68,y:138));p.addLine(to:CGPoint(x:104,y:110));p.addLine(to:CGPoint(x:129,y:70))
    },
    Path { p in
        p.move(to:CGPoint(x:-5,y:186));p.addQuadCurve(to:CGPoint(x:136,y:168),control:CGPoint(x:74,y:93))
        p.addQuadCurve(to:CGPoint(x:304,y:89),control:CGPoint(x:198,y:243));p.move(to:CGPoint(x:-5,y:241))
        p.addQuadCurve(to:CGPoint(x:148,y:249),control:CGPoint(x:84,y:145));p.addQuadCurve(to:CGPoint(x:310,y:158),control:CGPoint(x:240,y:295))
        p.move(to:CGPoint(x:19,y:62));p.addLine(to:CGPoint(x:59,y:22));p.addLine(to:CGPoint(x:105,y:62))
    },
]

private func artwork(_ lines: [[CGPoint]]) -> Path {
    Path { path in for points in lines { path.addLines(points) } }
}

private func rgb(_ hex: UInt64) -> Color {
    Color(red: Double((hex >> 16) & 255) / 255, green: Double((hex >> 8) & 255) / 255, blue: Double(hex & 255) / 255)
}

private func hexColor(_ text: String) -> Color {
    rgb(UInt64(text.trimmingCharacters(in: CharacterSet(charactersIn:"#")), radix:16) ?? 0xb2bec5)
}

struct PuzzleBoard: View {
    let puzzle: Puzzle
    let definition: PuzzleDefinition
    let board: BoardPosition
    var dimensions: [String: Double] = [:]
    var edit: ((Int) -> Void)?
    var turn: ((String) -> Void)?
    var face: Int? = nil
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var pose = Pose()
    @State private var selection: Int?
    @GestureState private var drag: CGSize = .zero
    @GestureState private var magnification: Double = 1

    private var home: Pose {
        if let face, let normal = definition.scene?.focus(face) {
            return Pose(yaw: atan2(normal.x, normal.z), pitch: min(1.54, max(-1.54, asin(normal.y))), zoom: 1.16)
        }
        switch puzzle.id {
        case "clock": return Pose(yaw:0.38, pitch:0.28, zoom:0.94)
        case "sq1": return Pose(yaw:0.52, pitch:0.48, zoom:0.94)
        case "gearshift": return Pose(yaw:0.65, pitch:0.47, zoom:0.88)
        default: return Pose()
        }
    }

    var body: some View {
        let until = board.turns.last?.end
        GeometryReader { geometry in
            let view = pose.shifted(drag)
            let camera = Pose(yaw: view.yaw, pitch: view.pitch, zoom: zoom(view.zoom * magnification))
            TimelineView(.animation(paused: reduceMotion || until == nil)) { clock in
                let frame = reduceMotion ? nil : board.turns.first(where: { $0.end > clock.date })
                Canvas { context, size in
                    let state = frame?.before ?? board.final
                    if let mesh = frame?.motion.rig ?? state.mesh ?? definition.scene {
                        draw(context, size, mesh, state, camera, frame?.motion, frame?.progress(at: clock.date) ?? 1)
                    }
                }
            }
            .contentShape(Rectangle())
            .gesture(DragGesture(minimumDistance: 8).updating($drag) { value, translation, _ in
                translation = value.translation
            }.onEnded { value in
                pose = pose.shifted(value.translation)
            })
            .simultaneousGesture(SpatialTapGesture().onEnded { tap in
                if reduceMotion || (until ?? .distantPast) <= Date() { pick(at: tap.location, size: geometry.size, pose: camera) }
            })
            .simultaneousGesture(MagnifyGesture().updating($magnification) { value, scale, _ in
                scale = value.magnification
            }.onEnded { value in
                pose.zoom = zoom(pose.zoom * value.magnification)
            })
        }
        .frame(height: edit == nil ? 305 : 278)
        .background(LinearGradient(colors: [rgb(0x263a4c), rgb(0x101b29)], startPoint: .topLeading, endPoint: .bottomTrailing))
        .clipShape(.rect(cornerRadius: 28))
        .overlay(alignment: .bottomTrailing) {
            GlassEffectContainer(spacing: 5) {
                HStack(spacing: 5) {
                    viewButton("minus", label: "缩小视图") { pose.zoom = zoom(pose.zoom / 1.4) }
                    viewButton("plus", label: "放大视图") { pose.zoom = zoom(pose.zoom * 1.4) }
                    viewButton("viewfinder", label: "复位视图") { pose = home }
                }
            }.padding(8)
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(puzzle.name + (edit == nil ? "立体互动视图" : "立体局面录入"))
        .task(id: until) {
            guard let until else { return }
            do { try await Task.sleep(for: .seconds(max(0, until.timeIntervalSinceNow))) }
            catch { return }
            if board.turns.last?.end == until { board.turns.removeAll() }
        }
        .onChange(of: puzzle.id, initial: true) { pose = home; selection = nil }
        .onChange(of: face) { pose = home; selection = nil }
    }

    private func viewButton(_ image: String, label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: image).frame(minWidth: 34, minHeight: 34)
        }.buttonStyle(.glass).buttonBorderShape(.circle).accessibilityLabel(label)
    }

    private func zoom(_ value: Double) -> Double { min(4, max(0.65, value)) }

    private func pick(at point: CGPoint, size: CGSize, pose: Pose) {
        guard edit != nil || turn != nil, let mesh = board.final.mesh ?? definition.scene else { return }
        let visible = Projection(pose, size).visible(mesh, motion: nil, progress: 1)
        guard let hit = visible.reversed().first(where: { item in
            (edit != nil ? item.tile.pick >= 0 : !item.tile.move.isEmpty) && item.path.contains(point)
        }) else { return }
        if let edit { selection = hit.tile.pick; edit(hit.tile.pick) }
        else if !hit.tile.move.isEmpty { turn?(hit.tile.move) }
    }

    private func color(_ code: UInt8, colors: [Color]) -> Color {
        if puzzle.id == "mirror" { return rgb(0xc6cfd5) }
        if puzzle.id == "pyram" && code == 76 { return rgb(0x537fcd) }
        let index = Int(code) - 65
        if colors.indices.contains(index) { return colors[index] }
        return letterColors[code] ?? rgb(0xbfc9d0)
    }

    private func draw(_ context: GraphicsContext, _ size: CGSize, _ mesh: PuzzleMesh, _ state: BoardState,
                      _ pose: Pose, _ motion: TurnMotion?, _ progress: Double) {
        let projection = Projection(pose, size)
        let colors = (definition.palette ?? []).map(hexColor)
        let d = projection.scale
        let floor = CGPoint(x: projection.origin.x, y: projection.origin.y + d * 0.77)
        var shade = context
        shade.translateBy(x: floor.x, y: floor.y)
        shade.scaleBy(x: 1, y: 0.29)
        shade.fill(Path(ellipseIn: CGRect(x: -d, y: -d, width: 2 * d, height: 2 * d)),
                   with: .radialGradient(Gradient(colors: [.black.opacity(0.62), .clear]), center: .zero, startRadius: 0, endRadius: d * 0.82))

        let detailed = mesh.kind == nil && mesh.plates < 2200
        for visible in projection.visible(mesh, motion: motion, progress: progress) {
            let tile = visible.tile
            let fixed = tile.fill != nil
            guard fixed || state.codes.indices.contains(tile.id) else { continue }
            let color = tile.fill ?? self.color(state.codes[tile.id], colors: colors)
            var points = visible.points
            var outline = visible.path
            if detailed && !fixed {
                context.fill(outline, with: .color(rgb(0x273344)))
                let center = visible.center
                points = points.map { CGPoint(x: center.x + 0.86 * ($0.x - center.x), y: center.y + 0.86 * ($0.y - center.y)) }
                outline = polygon(points)
            }
            context.fill(outline, with: .color(color))
            if visible.light < 1 { context.fill(outline, with: .color(.black.opacity(1 - visible.light))) }
            else { context.fill(outline, with: .color(.white.opacity((visible.light - 1) * 0.20))) }
            let edge: Color = fixed ? darkInk.opacity(0.35) : detailed ? .white.opacity(0.36) : rgb(0x283446)
            context.stroke(outline, with: .color(edge), style: StrokeStyle(lineWidth: fixed ? 0.35 : detailed ? 0.82 : 0.61, lineJoin: .round))
            if !fixed { adorn(context, tile.id, points, state) }
            if edit != nil, tile.pick >= 0, tile.pick == selection {
                context.stroke(outline, with: .color(.white), lineWidth: 2)
            }
        }
    }

    private func adorn(_ context: GraphicsContext, _ id: Int, _ points: [CGPoint], _ state: BoardState) {
        if state.marks.isEmpty && state.art.isEmpty && puzzle.id != "mirror" { return }
        let center = points.reduce(CGPoint.zero) { CGPoint(x:$0.x+$1.x/Double(points.count), y:$0.y+$1.y/Double(points.count)) }
        if let mark = state.marks[id] {
            context.draw(Text(mark).font(.caption2.monospaced().bold()).foregroundStyle(darkInk), at:center)
        }
        if puzzle.id == "mirror", state.codes.indices.contains(id), let size = dimensions[String(UnicodeScalar(state.codes[id]))] {
            context.draw(Text(size.formatted()).font(.caption2.monospacedDigit()).foregroundStyle(darkInk), at:center)
        }
        if state.art.indices.contains(id), state.art[id] >= 0, points.count == 4 {
            let value = state.art[id], direction = value % 4, source = value / 4, a = points[direction], b = points[(direction + 1) % 4],
                d = points[(direction + 3) % 4]
            func at(_ x: Double, _ y: Double) -> CGPoint {
                CGPoint(x:a.x + x*(b.x-a.x) + y*(d.x-a.x), y:a.y + x*(b.y-a.y) + y*(d.y-a.y))
            }
            var ink = context
            ink.clip(to:polygon(points))
            let crop = CGAffineTransform(translationX:-100*CGFloat(source%3),y:-100*CGFloat(source%9/3))
            let project = CGAffineTransform(a:(b.x-a.x)/100,b:(b.y-a.y)/100,c:(d.x-a.x)/100,d:(d.y-a.y)/100,tx:a.x,ty:a.y)
            let art = pictureArt[source/9].applying(crop).applying(project)
            ink.stroke(art, with:.color(darkInk.opacity(0.54)), style:StrokeStyle(lineWidth:2.5,lineCap:.round,lineJoin:.round))
            ink.stroke(art, with:.color(.white.opacity(0.64)), lineWidth:0.8)
            let arrow = Path { path in
                path.move(to:at(0.5,0.75)); path.addLine(to:at(0.5,0.24))
                path.move(to:at(0.32,0.44)); path.addLine(to:at(0.5,0.24)); path.addLine(to:at(0.68,0.44))
            }
            ink.stroke(arrow, with:.color(darkInk), style:StrokeStyle(lineWidth:1.7, lineCap:.round, lineJoin:.round))
            ink.draw(Text(String(source % 9 + 1)).font(.system(size:8, weight:.semibold, design:.monospaced)).foregroundStyle(darkInk), at:at(0.5,0.87))
        }
    }
}
