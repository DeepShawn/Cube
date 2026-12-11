import SwiftUI
import simd

private typealias Vec = SIMD3<Double>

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

        init(_ id: Int, _ points: [Vec], _ normal: Vec, anchor: Vec? = nil) {
            self.id = id
            self.points = points
            self.normal = normal
            center = points.reduce(.zero, +) / Double(points.count)
            self.anchor = anchor ?? center
        }
    }

    fileprivate let tiles: [Tile]
    let faceOf: [Int]
    let touch: [String]
    private enum CodingKeys: CodingKey { case polygons, normals, faceOf, touch, anchors }

    init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        let polygons = try values.decode([[Double]].self, forKey: .polygons)
        let normals = try values.decode([[Double]].self, forKey: .normals).flatMap(vectors)
        let faces = try values.decode([Int].self, forKey: .faceOf)
        let anchors = try values.decodeIfPresent([[Double]].self,forKey:.anchors)?.flatMap(vectors) ?? []
        faceOf = faces
        touch = try values.decode([String].self, forKey: .touch)
        tiles = polygons.enumerated().map { i, points in
            Tile(i, vectors(points), normals[faces[i]], anchor:anchors.indices.contains(i) ? anchors[i] : nil)
        }
    }
}

private struct Pose {
    var yaw = 0.57
    var pitch = 0.36
    var zoom = 1.0

    func shifted(_ offset: CGSize) -> Pose {
        Pose(yaw: yaw - offset.width * 0.011, pitch: min(1.53, max(-1.53, pitch + offset.height * 0.011)), zoom: zoom)
    }
}

private struct ProjectedTile {
    let id: Int
    let points: [CGPoint]
    let facing: Double
    let depth: Double
    var path: Path { polygon(points) }
}

private func polygon(_ points: [CGPoint]) -> Path {
    Path { path in
        guard let first = points.first else { return }
        path.move(to: first)
        path.addLines(Array(points.dropFirst()))
        path.closeSubpath()
    }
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
        scale = min(size.width, size.height) * 0.46 * pose.zoom
        origin = CGPoint(x: size.width/2, y: size.height/2)
    }

    func tile(_ tile: PuzzleMesh.Tile, rotation: simd_quatd?) -> ProjectedTile? {
        let facing = simd_dot(rotation?.act(tile.normal) ?? tile.normal, front)
        guard facing > 0.001 else { return nil }
        let points = tile.points.map { point in
            let v = rotation?.act(point) ?? point
            return CGPoint(x: origin.x + simd_dot(v, right) * scale, y: origin.y + simd_dot(v, down) * scale)
        }
        return ProjectedTile(id: tile.id, points: points, facing: facing, depth: simd_dot(rotation?.act(tile.center) ?? tile.center, front))
    }
}

private let darkInk = Color(red: 0.12, green: 0.16, blue: 0.19)
private let letterColors: [UInt8: Color] = [85:rgb(0xf7f4e5), 82:rgb(0xe45449), 70:rgb(0x46b68b),
    68:rgb(0xf6cb46), 76:rgb(0xf6a350), 66:rgb(0x5688d4)]
private let sideColors = [rgb(0x3588b1), rgb(0xc9574b), rgb(0x3d9f83), rgb(0xec9a4d)]
private let gearTeeth = [8,5,8,5,5,8,5,8]
private let gearCorners = ["URF", "UFL", "ULB", "UBR", "DFR", "DLF", "DBL", "DRB"]
private let pieceNames = Array("ABCDEFGHabcdefgh")
private let faceRight = [Vec(1,0,0), Vec(0,0,-1), Vec(1,0,0), Vec(1,0,0), Vec(0,0,1), Vec(-1,0,0)]
private let faceDown = [Vec(0,0,1), Vec(0,-1,0), Vec(0,-1,0), Vec(0,0,-1), Vec(0,-1,0), Vec(0,-1,0)]
private let netOffsets = [(1,0),(2,1),(1,1),(1,2),(0,1),(3,1)]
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

private func point(_ center: CGPoint, _ radius: Double, _ angle: Double) -> CGPoint {
    CGPoint(x: center.x + radius * sin(angle), y: center.y - radius * cos(angle))
}

private func line(_ a: CGPoint, _ b: CGPoint) -> Path {
    Path { $0.move(to:a); $0.addLine(to:b) }
}

private func posePoints(_ size: CGSize, _ polygons: [[CGPoint]]) -> [[CGPoint]] {
    let points = polygons.flatMap { $0 }
    guard let left = points.map(\.x).min(), let right = points.map(\.x).max(),
          let top = points.map(\.y).min(), let bottom = points.map(\.y).max(), right > left, bottom > top else { return [] }
    let k = min((size.width - 20) / (right - left), (size.height - 20) / (bottom - top))
    return polygons.map { $0.map { CGPoint(x: size.width/2 + ($0.x-(left+right)/2)*k, y: size.height/2 + ($0.y-(top+bottom)/2)*k) } }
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
    @GestureState private var drag: CGSize = .zero
    @GestureState private var magnification: Double = 1

    private var canOrbit: Bool { edit == nil && definition.scene != nil }

    var body: some View {
        let until = board.turns.last?.end
        GeometryReader { geometry in
            let size = geometry.size
            let view = pose.shifted(drag)
            let camera = Pose(yaw: view.yaw, pitch: view.pitch, zoom: max(0.65, min(2.6, view.zoom * magnification)))
            let canvas = TimelineView(.animation(paused: reduceMotion || until == nil)) { clock in
                let frame = reduceMotion ? nil : board.turns.first(where: { $0.end > clock.date })
                Canvas { context, size in
                    if edit != nil, definition.scene != nil {
                        drawNet(context, size, board.final)
                    } else if let mesh = definition.scene {
                        drawScene(context, size, mesh, camera, frame, frame?.progress(at: clock.date) ?? 1)
                    } else {
                        drawMechanism(context, size, frame, frame?.progress(at: clock.date) ?? 1)
                    }
                }
            }
            canvas
                .contentShape(Rectangle())
                .gesture(SpatialTapGesture().onEnded { tap in
                    if edit != nil { edit?(cell(at: tap.location, size: size) ?? -1) }
                    else if turn != nil, let mesh = board.final.mirror ?? definition.scene, until == nil {
                        let projection = Projection(camera, size)
                        let visible = mesh.tiles.compactMap { projection.tile($0, rotation:nil) }.sorted { $0.depth > $1.depth }
                        if let tile = visible.first(where: { $0.path.contains(tap.location) }), !mesh.touch[tile.id].isEmpty {
                            turn?(mesh.touch[tile.id])
                        }
                    }
                })
                .gesture(DragGesture(minimumDistance: 8).updating($drag) { value, translation, _ in
                    if canOrbit { translation = value.translation }
                }.onEnded { value in
                    if canOrbit { pose = pose.shifted(value.translation) }
                }, including: canOrbit ? .all : .subviews)
                .simultaneousGesture(MagnifyGesture().updating($magnification) { value, scale, _ in
                    if canOrbit { scale = value.magnification }
                }.onEnded { value in
                    if canOrbit { pose.zoom = max(0.65, min(2.6, pose.zoom * value.magnification)) }
                })
        }
        .frame(height: canOrbit ? 305 : 238)
        .background(.fill.tertiary, in: RoundedRectangle(cornerRadius: 28))
        .overlay(alignment: .bottomTrailing) {
            if canOrbit {
                Button { pose = Pose() } label: {
                    Image(systemName: "viewfinder").frame(minWidth: 44, minHeight: 44)
                }
                .buttonStyle(.glass)
                .accessibilityLabel("复位视图")
                .padding(8)
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(puzzle.name + (edit == nil ? "互动视图" : "局面录入图"))
        .task(id: until) {
            guard let until else { return }
            do { try await Task.sleep(for: .seconds(max(0, until.timeIntervalSinceNow))) }
            catch { return }
            if board.turns.last?.end == until { board.turns.removeAll() }
        }
        .onChange(of: puzzle.id) { pose = Pose() }
    }

    private func color(_ code: UInt8, colors: [Color]) -> Color {
        if puzzle.id == "mirror" { return rgb(0xbfcbd1) }
        if puzzle.id == "pyram", code == 76 { return rgb(0x5688d4) }
        if puzzle.id.hasPrefix("pg-"), code >= 65, colors.indices.contains(Int(code) - 65) { return colors[Int(code) - 65] }
        return letterColors[code] ?? .gray
    }

    private func drawScene(_ context: GraphicsContext, _ size: CGSize, _ geometry: PuzzleMesh, _ pose: Pose, _ frame: BoardTurn?, _ progress: Double) {
        let projection = Projection(pose,size)
        let state = frame?.before ?? board.final
        let mesh = state.mirror ?? geometry
        let colors = (definition.palette ?? []).map(hexColor)
        var drawn: [ProjectedTile] = []
        if let motion = frame?.motion, let axis = motion.axis.map(vectors)?.first,
           let angle = motion.angle, let low = motion.low, let high = motion.high, progress > 0 {
            let rotation = simd_quatd(angle: angle*progress, axis: simd_normalize(axis))
            for tile in mesh.tiles {
                let height = simd_dot(tile.anchor,axis)
                if let projected = projection.tile(tile, rotation: (low...high).contains(height) ? rotation : nil) { drawn.append(projected) }
            }
            for (i, cut) in (motion.cuts ?? []).enumerated() where !cut.isEmpty && state.mirror == nil {
                let points = vectors(cut), normal = i == 0 ? axis : -axis
                if let fixed = projection.tile(.init(-1, points, normal), rotation:nil) { drawn.append(fixed) }
                if let moving = projection.tile(.init(-1, points, -normal), rotation:rotation) { drawn.append(moving) }
            }
        } else {
            drawn = mesh.tiles.compactMap { projection.tile($0, rotation:nil) }
        }
        drawn.sort { $0.depth < $1.depth }
        let width: Double = mesh.tiles.count > 2100 ? 0.5 : mesh.tiles.count > 250 ? 0.8 : 2.0
        for tile in drawn {
            let path = tile.path
            guard tile.id >= 0, state.codes.indices.contains(tile.id) else {
                context.fill(path, with:.color(state.mirror == nil ? darkInk : rgb(0x777e86)))
                continue
            }
            context.fill(path, with:.color(color(state.codes[tile.id], colors:colors)))
            context.fill(path, with:.color(.black.opacity(max(0, (1 - tile.facing)*0.20))))
            context.stroke(path, with:.color(darkInk), style:StrokeStyle(lineWidth: width, lineJoin:.round))
            adorn(context, tile.id, tile.points, state)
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

    private func net(_ size: CGSize) -> [[CGPoint]] {
        let polygons: [[CGPoint]]
        if let source = definition.polygons {
            polygons = source.map { p in stride(from:0,to:p.count,by:2).map { CGPoint(x:p[$0], y:p[$0+1]) } }
        } else if let mirror = board.final.mirror {
            polygons = mirror.tiles.prefix(54).map { tile in
                let face = tile.id / 9, (x,y) = netOffsets[face]
                return tile.points.map { point in
                    CGPoint(x:Double(x)*1.25 + simd_dot(point,faceRight[face]),y:Double(y)*1.25 + simd_dot(point,faceDown[face]))
                }
            }
        } else if puzzle.id == "pyram" {
            polygons = (0..<4).flatMap { face in
                let x = Double(face % 2) * 3.35, y = Double(face / 2) * 2.85
                return (0..<3).flatMap { row in
                    (0...row*2).map { column in
                        let l = x + 1 + Double(column - row) / 2, t = y + Double(row) * 0.866
                        return column % 2 == 0 ? [CGPoint(x:l+0.5,y:t),CGPoint(x:l+1,y:t+0.866),CGPoint(x:l,y:t+0.866)] :
                            [CGPoint(x:l,y:t),CGPoint(x:l+1,y:t),CGPoint(x:l+0.5,y:t+0.866)]
                    }
                }
            }
        } else {
            let order = definition.size == 4 ? 2 : 3
            polygons = netOffsets.flatMap { x,y in
                (0..<order*order).map { index in
                    let col = Double(x*order + index%order) + Double(x)*0.09
                    let row = Double(y*order + index/order) + Double(y)*0.09
                    return [CGPoint(x:col,y:row),CGPoint(x:col+1,y:row),CGPoint(x:col+1,y:row+1),CGPoint(x:col,y:row+1)]
                }
            }
        }
        return posePoints(size,polygons.enumerated().map { index, points in
            if let face, definition.scene?.faceOf[index] != face { return [] }
            return points
        })
    }

    private func drawNet(_ context: GraphicsContext, _ size: CGSize, _ state: BoardState) {
        let colors = (definition.palette ?? []).map(hexColor)
        for (i, points) in net(size).enumerated() where state.codes.indices.contains(i) && !points.isEmpty {
            let path = polygon(points)
            context.fill(path, with:.color(color(state.codes[i], colors:colors)))
            context.stroke(path, with:.color(darkInk), lineWidth:0.85)
            adorn(context,i,points,state)
        }
    }

    private func mechanismCenter(_ side: Int, _ size: CGSize) -> CGPoint {
        CGPoint(x:size.width * (side == 0 ? 0.25 : 0.75), y:size.height / 2)
    }

    private func dial(_ i: Int, _ size: CGSize) -> CGRect {
        let clock = puzzle.id == "clock"
        let diameter = min(size.height - 38, size.width / 2 - 22)
        let unit = clock ? diameter / 3 : min(size.height / 2, size.width / 4) * 0.84
        let center: CGPoint
        if clock {
            let panel = mechanismCenter(i/9,size)
            center = CGPoint(x:panel.x + Double(i%3 - 1)*unit, y:panel.y + Double(i%9/3 - 1)*unit)
        } else {
            center = CGPoint(x:size.width/4*(Double(i%4)+0.5), y:size.height/2*(Double(i/4)+0.5) - 7)
        }
        return CGRect(x:center.x-unit*0.46,y:center.y-unit*0.46,width:unit*0.92,height:unit*0.92)
    }

    private func squareSlot(_ i: Int, _ size: CGSize, _ angle: Double = 0) -> [CGPoint] {
        let center = mechanismCenter(i/12,size), radius = min(size.width * 0.215, size.height * 0.39)
        let start = Double(i%12)*Double.pi/6 + .pi + angle
        return [center] + (0...5).map { point(center,radius,start + Double($0) * .pi / 30) }
    }

    private func drawMechanism(_ context: GraphicsContext, _ size: CGSize, _ frame: BoardTurn?, _ progress: Double) {
        let flip = frame?.motion.flip == true
        let state = (flip && progress >= 0.5 ? frame?.after : frame?.before) ?? board.final
        let deltas = frame?.motion.deltas ?? []
        let width = abs(cos(progress * .pi))
        if puzzle.id == "sq1" {
            for i in 0..<min(24,state.codes.count) {
                let side = i/12, piece = Int(state.codes[i])-65
                guard pieceNames.indices.contains(piece) else { continue }
                let angle = deltas.indices.contains(side) ? deltas[side]*progress * .pi/6 : 0
                let points = squareSlot(i,size,angle), path = polygon(points), center = points[0]
                var ink = context
                if flip, side == 0 ? i%12 >= 6 : i%12 < 6 {
                    ink.translateBy(x:center.x,y:0); ink.scaleBy(x:width,y:1); ink.translateBy(x:-center.x,y:0)
                }
                ink.fill(path, with:.color(piece%8<4 ? rgb(0xf4efe5) : rgb(0xeecd61)))
                ink.stroke(path, with:.color(darkInk.opacity(0.5)),lineWidth:1)
                let geometricSide = piece%8 >= 4 ? ((3-piece%4)+4)%4 : piece%4
                let edge = Path { $0.move(to:points[1]); $0.addLines(Array(points.dropFirst(2))) }
                ink.stroke(edge, with:.color(sideColors[geometricSide]),lineWidth:3.5)
                let label = point(center, min(size.width*0.14,61), Double(i%12)*Double.pi/6 + .pi*13/12 + angle)
                ink.draw(Text(String(pieceNames[piece])).font(.caption.monospaced()).foregroundStyle(darkInk), at:label)
            }
            if state.codes.count > 24 {
                context.draw(Text(state.codes[24] == 65 ? "腰层 · 正向" : "腰层 · 翻转").font(.caption).foregroundStyle(.secondary), at:CGPoint(x:size.width/2,y:size.height-20))
            }
        } else {
            let clock = puzzle.id == "clock"
            for i in 0..<min(state.codes.count,clock ? 18 : 8) {
                let rect = dial(i,size), center = CGPoint(x:rect.midX,y:rect.midY), radius = rect.width/2
                var ink = context
                if flip {
                    let panel = mechanismCenter(i/9,size)
                    ink.translateBy(x:panel.x,y:0); ink.scaleBy(x:width,y:1); ink.translateBy(x:-panel.x,y:0)
                }
                let steps = clock ? 12 : gearTeeth[i]
                let n = Int(state.codes[i]) - (clock ? 65 : 48)
                let ticks = Double(n) + (deltas.indices.contains(i) ? deltas[i]*progress : 0)
                let angle = ticks * Double.pi * 2 / Double(steps)
                let dial: Path
                if clock {
                    dial = Path(ellipseIn:rect)
                } else {
                    let spacing = Double.pi / Double(steps * 2)
                    let points: [CGPoint] = (0..<(steps * 4)).map { k in
                        let tip: CGFloat = k % 4 == 1 || k % 4 == 2 ? 1 : 0.78
                        let length = Double(radius * tip)
                        let bearing = angle + Double(k) * spacing
                        return point(center,length,bearing)
                    }
                    dial = polygon(points)
                }
                ink.fill(dial, with:.color(clock ? (i<9 ? rgb(0xecf6f1) : rgb(0xd9e7ed)) : (steps==8 ? rgb(0xb9d3e3) : rgb(0xe8d29e))))
                ink.stroke(dial,with:.color(darkInk),lineWidth:1)
                if clock {
                    for tick in 0..<12 {
                        let t = Double(tick)*Double.pi/6
                        ink.stroke(line(point(center,radius*0.8,t), point(center,radius*0.68,t)),with:.color(darkInk),lineWidth:1)
                    }
                }
                ink.stroke(line(center,point(center,radius*0.66,angle)),with:.color(rgb(0xb5413a)),style:StrokeStyle(lineWidth:2.3,lineCap:.round))
                let caption = clock ? String(n == 0 ? 12 : n) : gearCorners[i] + " · " + String(n)
                let anchor = CGPoint(x:center.x,y:center.y + radius*(clock ? 0.42 : 1.25))
                ink.draw(Text(caption).font(.caption2.monospacedDigit()).foregroundStyle(clock ? darkInk : .primary),at:anchor)
            }
        }
    }

    private func cell(at point: CGPoint, size: CGSize) -> Int? {
        if puzzle.id == "sq1" {
            if point.y >= size.height-38 { return 24 }
            return (0..<24).first { polygon(squareSlot($0,size)).contains(point) }
        }
        if puzzle.id == "gearshift" || puzzle.id == "clock" {
            return (0..<(puzzle.id == "clock" ? 18 : 8)).first { dial($0,size).contains(point) }
        }
        return net(size).firstIndex { !$0.isEmpty && polygon($0).contains(point) }
    }
}
