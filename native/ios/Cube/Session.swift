import Foundation
import Observation

struct BoardState {
    let codes: [UInt8]
    var art: [Int] = []
    var marks: [Int: String] = [:]
    var mesh: PuzzleMesh?

    init(_ state: String) { codes = Array(state.utf8) }
}

struct BoardTurn {
    let before: BoardState
    let motion: TurnMotion
    let start: Date
    let end: Date

    func progress(at date: Date) -> Double {
        let t = min(1, max(0, date.timeIntervalSince(start) / end.timeIntervalSince(start)))
        return t * t * (3 - 2 * t)
    }
}

@MainActor @Observable final class BoardPosition {
    var final = BoardState("")
    var turns: [BoardTurn] = []

    func display(_ state: BoardState, motion: TurnMotion? = nil) {
        if let motion {
            animate([(state, motion)], fast: false)
        } else {
            turns.removeAll(keepingCapacity: true)
            final = state
        }
    }

    func animate(_ frames: [(BoardState, TurnMotion)], fast: Bool) {
        guard !frames.isEmpty else { return }
        let now = Date()
        turns.removeAll { $0.end <= now }
        var start = max(now, turns.last?.end ?? now)
        var before = final
        var upcoming: [BoardTurn] = []
        for (state, motion) in frames {
            let long = motion.flip == true || motion.token?.hasSuffix("2") == true
            let duration = motion.token?.hasPrefix("pin:") == true ? 0.22 :
                fast ? (long ? 0.155 : 0.115) : max(0.14, (long ? 0.47 : 0.365) / (1 + Double(turns.count) * 0.15))
            let end = start.addingTimeInterval(duration)
            upcoming.append(BoardTurn(before: before, motion: motion, start: start, end: end))
            before = state
            start = end
        }
        turns.append(contentsOf: upcoming)
        final = before
    }
}

@MainActor @Observable final class Walkthrough {
    let lesson: Lesson
    let board = BoardPosition()
    var step = 0
    var state: String
    var playing = false
    var pace = 0.76

    init(_ lesson: Lesson, initial: BoardState) {
        self.lesson = lesson
        self.state = lesson.start
        board.display(initial)
    }
}

@MainActor @Observable final class CubeSession {
    enum Tab: String { case play, learn, solve, time }
    private let rules: Rules
    let puzzles: [Puzzle]
    let references: [Reference]
    private(set) var puzzle: Puzzle
    private(set) var definition: PuzzleDefinition
    private(set) var lessons: [Lesson] = []
    let playBoard = BoardPosition()
    let editBoard = BoardPosition()
    var tab: Tab = .play
    var notice = ""
    var history: [String] = []
    private var positions: [String] = []
    var step = 0
    var mix: [String] = []
    private var provenance: [String]?
    private var ranked = false
    var virtualStart: Date?
    private var virtualPlayer = ""
    private(set) var pins: Set<String> = []
    var player: String = UserDefaults.standard.string(forKey: "player") ?? "我" {
        didSet { UserDefaults.standard.set(player, forKey: "player") }
    }
    var scores: [Score] = ScoreArchive.load() {
        didSet { ScoreArchive.save(scores) }
    }
    var dimensions: [String: Double] = (UserDefaults.standard.dictionary(forKey: "mirrorDimensions") as? [String: Double]) ??
        ["U":9, "R":12, "F":15, "D":27, "L":24, "B":21, "center":18]
    var target = false
    var a = ""
    var b = ""
    var traceA = "[]"
    var traceB = "[]"
    var answer: Walkthrough?
    var course: Walkthrough?
    var solving = false
    var solveMessage = ""
    private var request: UUID?
    private var solver: Task<Void, Never>?

    init() throws {
        let rules = try Rules()
        self.rules = rules
        puzzles = try rules.read("catalog")
        references = try JSONDecoder().decode([Reference].self, from: Data(Rules.resource("reference-index.json").utf8))
        guard let initial = puzzles.first(where: { $0.id == UserDefaults.standard.string(forKey: "puzzle") }) ?? puzzles.first else {
            throw CubeError(message: "找不到魔方目录。")
        }
        puzzle = initial
        definition = try rules.read("definition", initial.id)
        try load(initial, definition: definition)
    }

    private func load(_ selected: Puzzle, definition loaded: PuzzleDefinition) throws {
        let learned: [Lesson] = try rules.read("lessons", selected.id)
        definition = loaded
        puzzle = selected
        lessons = learned
        course = learned.first.map { Walkthrough($0, initial: appearance($0.start, pins: reviewPins)) }
        pins = []
        a = loaded.solved
        b = loaded.solved
        traceA = "[]"
        traceB = "[]"
        target = false
        editBoard.display(appearance(loaded.solved))
        practice(loaded.solved, trace: [])
        invalidateSolution()
    }

    func select(_ selected: Puzzle) {
        guard selected != puzzle else { return }
        do {
            let loaded: PuzzleDefinition = try rules.read("definition", selected.id)
            try load(selected, definition: loaded)
            UserDefaults.standard.set(selected.id, forKey: "puzzle")
        } catch { notice = error.localizedDescription }
    }

    var state: String { positions[step] }
    var isSolved: Bool { state == definition.solved }
    var displayPlayer: String {
        let name = player.trimmingCharacters(in: .whitespacesAndNewlines)
        return name.isEmpty ? "我" : name
    }

    private var hasMechanism: Bool { definition.scene?.kind != nil }
    private var reviewPins: Set<String> { puzzle.id == "clock" ? ["UL", "DL"] : [] }

    func appearance(_ state: String, pins: Set<String> = [], withMechanism: Bool = true) -> BoardState {
        var value = BoardState(state)
        if puzzle.id == "picture" { value.art = (try? rules.read("tiles", puzzle.id, [state])) ?? [] }
        if puzzle.id == "mirror", let json = try? Rules.encode(dimensions) {
            value.mesh = try? rules.read("mirrorMesh", puzzle.id, [state,json])
        }
        if hasMechanism && withMechanism {
            value.mesh = try? rules.read("mechanism", puzzle.id, [state, "", pins.sorted().joined(separator: ",")])
        }
        if puzzle.id == "band222" {
            let corners = [[3,4,9], [2,8,17], [0,16,21], [1,20,5], [13,11,6], [12,19,10], [14,23,18], [15,7,22]]
            for corner in corners where corner.allSatisfy({ $0 < value.codes.count }) {
                let code = String(decoding: corner.map { value.codes[$0] }.sorted(), as: UTF8.self)
                let mark = ["DFL":"A", "BDL":"A", "BRU":"B", "BDR":"B"][code]
                for i in corner { value.marks[i] = mark }
            }
        }
        return value
    }

    func canTurn(_ move: String) -> Bool {
        switch puzzle.id {
        case "band222", "sq1": (try? rules.read("canTurn", puzzle.id, [state, move])) ?? false
        default: true
        }
    }

    func practice(_ initial: String, trace: [String]? = nil, ranked: Bool = false, redraw: Bool = true) {
        provenance = trace ?? (initial == definition.solved ? [] : nil)
        self.ranked = ranked
        step = 0
        history = []
        positions = [initial]
        virtualStart = nil
        if redraw { playBoard.display(appearance(initial, pins: pins)) }
        tab = .play
    }

    func scramble() throws -> [String] { try rules.read("scramble", puzzle.id) }

    func shuffle() {
        do {
            try rearrange(try scramble(), ranked: true)
        } catch { notice = error.localizedDescription }
    }

    func reset() {
        do { try rearrange([], ranked: false) }
        catch { notice = error.localizedDescription }
    }

    private func turnMotion(_ move: String, from state: String, pins: Set<String> = []) throws -> TurnMotion {
        try rules.read("motion", puzzle.id, [move, state, pins.sorted().joined(separator: ",")])
    }

    private func flippedPins(_ move: String, _ pins: Set<String>) throws -> Set<String> {
        guard puzzle.id == "clock", move == "y2" else { return pins }
        let flipped: [String] = try rules.read("pins", puzzle.id, [pins.sorted().joined(separator: ",")])
        return Set(flipped)
    }

    private func rearrange(_ mix: [String], ranked: Bool) throws {
        let known = provenance.map { $0 + Array(history.prefix(step)) }
        let undo: [String] = try (known ?? []).reversed().map { try rules.read("inverse", puzzle.id, [$0]) }
        let sequence = undo + mix
        var next = known == nil ? definition.solved : state
        var raised = pins
        var frames: [(BoardState, TurnMotion)] = []
        for (i, move) in sequence.enumerated() {
            let motion = try turnMotion(move, from: next, pins: raised)
            next = try rules.read("turn", puzzle.id, [next, move])
            raised = try flippedPins(move, raised)
            frames.append((appearance(next, pins: raised, withMechanism: i == sequence.count - 1), motion))
        }
        if known == nil { playBoard.display(appearance(definition.solved, pins: pins)) }
        pins = raised
        self.mix = mix
        practice(next, trace: mix, ranked: ranked, redraw: frames.isEmpty)
        playBoard.animate(frames, fast: true)
    }

    func turn(_ move: String) {
        if puzzle.id == "clock", move.hasPrefix("pin:") {
            togglePin(String(move.dropFirst(4)))
            return
        }
        do {
            let next: String = try rules.read("turn", puzzle.id, [state, move])
            let motion = try turnMotion(move, from: state, pins: pins)
            pins = try flippedPins(move, pins)
            history = Array(history.prefix(step)) + [move]
            positions = Array(positions.prefix(step + 1)) + [next]
            step += 1
            playBoard.display(appearance(next, pins: pins), motion: motion)
            if ranked {
                let now = Date()
                if virtualStart == nil { virtualStart = now; virtualPlayer = displayPlayer }
                if next == definition.solved, let start = virtualStart {
                    record("virtual", milliseconds: now.timeIntervalSince(start) * 1000, scramble: mix, penalty: "OK", person: virtualPlayer)
                    ranked = false
                    virtualStart = nil
                }
            }
        } catch { notice = error.localizedDescription }
    }

    func wheel(_ corner: String, _ ticks: Int) {
        do {
            let moves: [String] = try rules.read("wheel", "clock", [pins.sorted().joined(separator: ","), corner, String(ticks)])
            for move in moves { turn(move) }
        } catch { notice = error.localizedDescription }
    }

    func togglePin(_ pin: String) {
        do {
            let motion = try turnMotion("pin:" + pin, from: state, pins: pins)
            if pins.contains(pin) { pins.remove(pin) } else { pins.insert(pin) }
            playBoard.display(appearance(state, pins: pins), motion: motion)
        } catch { notice = error.localizedDescription }
    }

    func seek(_ delta: Int) {
        let next = step + delta
        guard positions.indices.contains(next) else { return }
        do {
            let move: String = delta > 0 ? history[step] : try rules.read("inverse", puzzle.id, [history[next]])
            let motion = try turnMotion(move, from: state, pins: pins)
            pins = try flippedPins(move, pins)
            step = next
            ranked = false
            virtualStart = nil
            playBoard.display(appearance(state, pins: pins), motion: motion)
        } catch { notice = error.localizedDescription }
    }

    func lesson(_ index: Int) {
        guard lessons.indices.contains(index) else { return }
        let lesson = lessons[index]
        course = Walkthrough(lesson, initial: appearance(lesson.start, pins: reviewPins))
    }

    func replay(_ item: Walkthrough, to target: Int, animate: Bool = true) {
        guard (0...item.lesson.moves.count).contains(target) else { return }
        let moves = item.lesson.moves
        do {
            var motion: TurnMotion?
            let state: String
            if target == item.step + 1 || target == item.step - 1 {
                let move: String = target > item.step ? moves[item.step] : try rules.read("inverse", puzzle.id, [moves[target]])
                state = try rules.read("turn", puzzle.id, [item.state, move])
                if animate { motion = try turnMotion(move, from: item.state, pins: reviewPins) }
            } else if target == moves.count {
                state = item.lesson.target
            } else if target == 0 {
                state = item.lesson.start
            } else {
                state = try rules.apply(puzzle.id, item.lesson.start, Array(moves.prefix(target)))
            }
            item.step = target
            item.state = state
            item.board.display(appearance(state, pins: reviewPins), motion: motion)
        } catch { notice = error.localizedDescription; item.playing = false }
    }

    func setSide(_ isTarget: Bool) { target = isTarget; editBoard.display(appearance(target ? b : a)) }

    func edit(_ state: String, trace: String = "") {
        if target { b = state; traceB = trace } else { a = state; traceA = trace }
        editBoard.display(appearance(state))
        invalidateSolution()
    }

    func usePracticeState() {
        let trace = provenance.flatMap { try? Rules.encode($0 + Array(history.prefix(step))) } ?? ""
        edit(state, trace: trace)
    }

    func editCell(_ i: Int, value: Int) {
        let id = puzzle.id
        var state = Array((target ? b : a).utf8)
        guard state.indices.contains(i), definition.faces.indices.contains(value) else { return }
        do {
            if ["clock", "sq1", "gearshift"].contains(id) {
                let next: String = try rules.read("edit", id, [String(decoding: state, as: UTF8.self), String(i), String(value)])
                edit(next)
            } else if id == "picture" && i % 9 == 4 {
                let index = 54 + i / 9
                state[index] = 48 + (state[index] - 48 + 1) % 4
                edit(String(decoding: state, as: UTF8.self))
            } else if !(["333", "mirror"].contains(id) && i % 9 == 4) {
                state[i] = id.hasPrefix("pg-") ? UInt8(65 + value) : definition.faces[value].utf8.first ?? 65
                edit(String(decoding: state, as: UTF8.self))
            }
        } catch { notice = error.localizedDescription }
    }

    func calibrate(_ values: [String: Double]) throws {
        let error: String = try rules.read("calibrate", "mirror", [Rules.encode(values)])
        if !error.isEmpty { throw CubeError(message: error) }
        dimensions = values
        UserDefaults.standard.set(values, forKey: "mirrorDimensions")
        playBoard.display(appearance(state))
        editBoard.display(appearance(target ? b : a))
        if let course { course.board.display(appearance(course.state)) }
        if let answer { answer.board.display(appearance(answer.state)) }
    }

    private func invalidateSolution() {
        cancelSolve()
        answer = nil
        solveMessage = ""
    }

    func cancelSolve() {
        solver?.cancel()
        solver = nil
        request = nil
        solving = false
    }

    func solve(limit: Int) {
        cancelSolve()
        answer = nil
        let id = puzzle.id, first = a, goal = b, left = traceA, right = traceB
        do {
            let badA: String = try rules.read("validate", id, [first])
            let badB: String = try rules.read("validate", id, [goal])
            if !badA.isEmpty || !badB.isEmpty {
                solveMessage = !badA.isEmpty ? "起点 A · " + badA : "目标 B · " + badB
                return
            }
        } catch { solveMessage = error.localizedDescription; return }
        solving = true
        solveMessage = "正在本机计算…"
        let token = UUID()
        request = token
        solver = Task { [weak self] in
            let result = await SolveQueue.run(id: id, a: first, b: goal, traceA: left, traceB: right, limit: String(limit))
            guard let self, !Task.isCancelled, self.request == token else { return }
            self.solving = false
            switch result {
            case .success(let moves):
                self.solveMessage = moves.isEmpty ? "起点与目标相同。" : "找到 \(moves.count) 步解法。"
                self.answer = Walkthrough(Lesson(title:"解法回放", text:"", moves:moves, start:first, target:goal),
                                          initial:self.appearance(first, pins:self.reviewPins))
            case .failure(let error): self.solveMessage = error.localizedDescription
            }
        }
    }

    func record(_ mode: String, milliseconds: Double, scramble: [String], penalty: String, person: String? = nil) {
        scores.append(Score(id: UUID().uuidString, puzzle: puzzle.id, player: person ?? displayPlayer, mode: mode,
                            ms: milliseconds, penalty: penalty, at: Date().timeIntervalSince1970 * 1000,
                            scramble: scramble.joined(separator: " ")))
    }
}

private enum SolveQueue {
    private static let queue = DispatchQueue(label: "io.github.deepshawn.cube.solver", qos: .userInitiated)
    static func run(id: String, a: String, b: String, traceA: String, traceB: String, limit: String) async -> Result<[String], Error> {
        await withCheckedContinuation { continuation in
            queue.async {
                continuation.resume(returning: Result { try Rules().solve(id, a, b, traceA, traceB, limit) })
            }
        }
    }
}
