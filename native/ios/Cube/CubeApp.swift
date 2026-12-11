import SwiftUI

@main struct CubeApp: App {
    @State private var startup: Result<CubeSession, Error>

    init() {
        _startup = State(initialValue: Result { try CubeSession() })
    }

    var body: some Scene {
        WindowGroup {
            switch startup {
            case .success(let session):
                CubeHome(session: session)
                    .task { runSmokeTestIfRequested() }
            case .failure(let error):
                ContentUnavailableView("无法打开 Cube", systemImage:"cube", description:Text(error.localizedDescription))
            }
        }
    }

    private func runSmokeTestIfRequested() {
        guard ProcessInfo.processInfo.arguments.contains("--self-test") else { return }
        Task.detached(priority: .utility) {
            let result: String
            do {
                let rules = try Rules()
                let puzzles: [Puzzle] = try rules.read("catalog")
                for puzzle in puzzles {
                    let definition: PuzzleDefinition = try rules.read("definition",puzzle.id)
                    let lessons: [Lesson] = try rules.read("lessons",puzzle.id)
                    guard let lesson = lessons.first, let move = lesson.moves.first else { throw CubeError(message:puzzle.id + " missing tutorial") }
                    let next: String = try rules.read("turn",puzzle.id,[lesson.start,move])
                    let back: String = try rules.read("unturn",puzzle.id,[next,move])
                    let motion: TurnMotion = try rules.read("motion",puzzle.id,[move,lesson.start])
                    guard let mesh = definition.scene, back == lesson.start,
                          (motion.axis?.count == 3 && (mesh.hasSolidSurfaces || motion.cuts?.isEmpty == false)) ||
                          (mesh.hasSolidSurfaces && motion.rig?.hasPartMotion == true) else {
                        throw CubeError(message:puzzle.id + " invalid motion")
                    }
                }
                result = "PASS \(puzzles.count) puzzles"
            } catch { result = "FAIL " + error.localizedDescription }
            let file = URL.documentsDirectory.appending(path:"cube-self-test.txt")
            try? result.write(to:file,atomically:true,encoding:.utf8)
        }
    }
}

struct CubeHome: View {
    @Bindable var session: CubeSession
    @State private var directory = false

    var body: some View {
        TabView(selection:$session.tab) {
            Tab("练习",systemImage:"cube",value:.play) {
                page("练习") { PracticeView(session:session).id(session.puzzle.id) }
            }
            Tab("教学",systemImage:"book.closed",value:.learn) {
                page("教学") { LessonView(session:session).id(session.puzzle.id) }
            }
            Tab("求解",systemImage:"paintpalette",value:.solve) {
                page("求解") { SolverView(session:session).id(session.puzzle.id) }
            }
            Tab("成绩",systemImage:"stopwatch",value:.time) {
                page("计时与成绩") { ScoresView(session:session).id(session.puzzle.id) }
            }
        }
        .sheet(isPresented:$directory) { DirectoryView(session:session) }
        .alert("Cube", isPresented: Binding(get:{ !session.notice.isEmpty }, set:{ if !$0 { session.notice = "" } })) {
            Button("好") { session.notice = "" }
        } message: { Text(session.notice) }
        .onChange(of: session.tab) { _, tab in
            if tab != .learn { session.course?.playing = false }
            if tab != .solve { session.answer?.playing = false }
        }
    }

    private func page<Content: View>(_ title: String, @ViewBuilder _ content: () -> Content) -> some View {
        NavigationStack {
            ScrollView {
                VStack(alignment:.leading,spacing:16) {
                    Text(session.puzzle.name).font(.title2.bold()).accessibilityAddTraits(.isHeader)
                    content()
                }
                .frame(maxWidth:720)
                .padding(.horizontal,16)
                .padding(.vertical,8)
                .frame(maxWidth:.infinity)
            }
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement:.topBarTrailing) {
                    Button { directory = true } label: { Label("更换型号",systemImage:"square.grid.2x2") }
                        .accessibilityIdentifier("choose-puzzle")
                }
            }
            .scrollDismissesKeyboard(.interactively)
        }
    }
}

private struct DirectoryView: View {
    let session: CubeSession
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    @State private var references = false

    private func key(_ value: String) -> String {
        value.folding(options:[.caseInsensitive,.diacriticInsensitive,.widthInsensitive],locale:.current)
            .replacingOccurrences(of:"×",with:"x").filter { $0.isLetter || $0.isNumber }
    }

    var body: some View {
        NavigationStack {
            let term = key(query)
            List {
                Picker("范围",selection:$references) {
                    Text("可交互型号").tag(false)
                    Text("收藏资料").tag(true)
                }.pickerStyle(.segmented).listRowBackground(Color.clear)
                if references {
                    let rows = session.references.filter { term.isEmpty || key($0.name + $0.family).contains(term) }
                    ForEach(rows.indices,id:\.self) { index in
                        let row = rows[index]
                        NavigationLink {
                            List {
                                if let id = row.id, let puzzle = session.puzzles.first(where:{ $0.id == id }) {
                                    Button("打开 \(puzzle.name)") { select(puzzle) }
                                }
                                if let source = row.source, source.scheme == "https" { Link("原站资料",destination:source) }
                                ForEach(row.photos.indices,id:\.self) { index in
                                    if row.photos[index].scheme == "https" { Link("照片 \(index + 1)",destination:row.photos[index]) }
                                }
                            }.navigationTitle(row.name)
                        } label: {
                            VStack(alignment:.leading) { Text(row.name); Text(row.family).font(.caption).foregroundStyle(.secondary) }
                        }
                    }
                } else {
                    let aliases = term.isEmpty ? Set<String>() : Set(session.references.filter { key($0.name).contains(term) }.compactMap(\.id))
                    ForEach(session.puzzles.filter { term.isEmpty || key($0.name + $0.id).contains(term) || aliases.contains($0.id) }) { puzzle in
                        Button { select(puzzle) } label: {
                            HStack {
                                Text(puzzle.name).foregroundStyle(.primary)
                                Spacer()
                                if puzzle == session.puzzle { Image(systemName:"checkmark").accessibilityLabel("当前型号") }
                            }.frame(minHeight:44)
                        }
                    }
                }
            }
            .searchable(text:$query,prompt:"搜索型号或名称")
            .navigationTitle("魔方目录")
            .toolbar { ToolbarItem(placement:.cancellationAction) { Button("关闭",systemImage:"xmark") { dismiss() } } }
        }
    }

    private func select(_ puzzle: Puzzle) {
        session.select(puzzle)
        session.tab = .play
        dismiss()
    }
}

private struct PracticeView: View {
    @Bindable var session: CubeSession
    @State private var selected = ""
    @State private var calibration = false
    @State private var wheel = "UL"
    @State private var ticks = 1
    @State private var top = 1
    @State private var bottom = 0

    var body: some View {
        PuzzleBoard(puzzle:session.puzzle,definition:session.definition,board:session.playBoard,
                    dimensions:session.dimensions,turn:{ if session.canTurn($0) { session.turn($0) } })
        HStack {
            Text(session.isSolved ? "已复原" : "\(session.step) 步").foregroundStyle(.secondary)
            Spacer()
            if let start = session.virtualStart {
                TimelineView(.periodic(from:start,by:0.05)) { Text(timerText($0.date.timeIntervalSince(start))).monospacedDigit() }
            }
        }.font(.subheadline)
        GlassEffectContainer(spacing:8) {
            HStack(spacing:8) {
                Button("打乱", systemImage:"shuffle", action:session.shuffle).buttonStyle(.glassProminent)
                Button("撤销",systemImage:"arrow.uturn.backward") { session.seek(-1) }.labelStyle(.iconOnly).disabled(session.step == 0)
                Button("重做",systemImage:"arrow.uturn.forward") { session.seek(1) }.labelStyle(.iconOnly).disabled(session.step == session.history.count)
                Button("复位",systemImage:"arrow.counterclockwise",action:session.reset).labelStyle(.iconOnly)
            }.buttonStyle(.glass).controlSize(.large)
        }
        if !session.mix.isEmpty {
            Text(session.mix.joined(separator:" ")).font(.footnote.monospaced()).foregroundStyle(.secondary).textSelection(.enabled)
        }
        if session.puzzle.id == "clock" { clockControls }
        else if session.puzzle.id == "sq1" { squareControls }
        else { moveControls }
        if session.puzzle.id == "mirror" {
            Button("校准镜面尺寸",systemImage:"ruler") { calibration = true }.buttonStyle(.glass)
        }
    }

    private var moveControls: some View {
        let moves = session.definition.moves
        let quick = moves.count <= 40 ? moves : moves.filter { ["U","R","F","D","L","B","U'","R'","F'","D'","L'","B'"].contains($0) }
        return VStack(alignment:.leading,spacing:10) {
            LazyVGrid(columns:[GridItem(.adaptive(minimum:58),spacing:7)],spacing:7) {
                ForEach(quick,id:\.self) { move in
                    Button { session.turn(move) } label: { Text(move).font(.body.monospaced()).frame(maxWidth:.infinity,minHeight:30) }
                        .buttonStyle(.bordered).disabled(!session.canTurn(move)).accessibilityLabel("转动 " + move)
                }
            }
            if moves.count > 40 {
                HStack {
                    Picker("转层",selection:$selected) {
                        Text("选择转层").tag("")
                        ForEach(moves,id:\.self) { Text($0).tag($0) }
                    }.pickerStyle(.menu)
                    Button("转动",systemImage:"arrow.clockwise") { session.turn(selected) }.buttonStyle(.glass).disabled(selected.isEmpty)
                }
            }
        }
        .sheet(isPresented:$calibration) { CalibrationView(session:session) }
    }

    private var clockControls: some View {
        VStack(alignment:.leading,spacing:12) {
            HStack {
                ForEach(["UL","UR","DL","DR"],id:\.self) { pin in
                    Button { session.togglePin(pin) } label: {
                        Label(pin,systemImage:session.pins.contains(pin) ? "circle.inset.filled" : "circle").font(.footnote.monospaced())
                    }.buttonStyle(.glass).accessibilityLabel(pin + "针").accessibilityValue(session.pins.contains(pin) ? "已顶起" : "已按下")
                }
            }
            HStack {
                Picker("转轮",selection:$wheel) { ForEach(["UL","UR","DL","DR"],id:\.self) { Text($0).tag($0) } }
                Picker("格数",selection:$ticks) { ForEach([-5,-4,-3,-2,-1,1,2,3,4,5,6],id:\.self) { Text(String($0)).tag($0) } }
            }.pickerStyle(.menu)
            HStack {
                Button("拨动转轮") { session.wheel(wheel,ticks) }
                Button("翻面 y2") { session.turn("y2") }
            }.buttonStyle(.glass)
        }
    }

    private var squareControls: some View {
        VStack(alignment:.leading,spacing:10) {
            HStack {
                Picker("上层",selection:$top) { ForEach(-5...6,id:\.self) { Text(String($0)).tag($0) } }
                Picker("下层",selection:$bottom) { ForEach(-5...6,id:\.self) { Text(String($0)).tag($0) } }
            }.pickerStyle(.menu)
            HStack {
                Button("转动上下层") { session.turn("(\(top),\(bottom))") }.disabled(top == 0 && bottom == 0)
                Button("切片 /") { session.turn("/") }.disabled(!session.canTurn("/"))
            }.buttonStyle(.glass)
        }
    }
}

private struct CalibrationView: View {
    let session: CubeSession
    @Environment(\.dismiss) private var dismiss
    @State private var values: [String:Double] = [:]
    @State private var error = ""

    var body: some View {
        NavigationStack {
            Form {
                ForEach(["U","R","F","D","L","B","center"],id:\.self) { key in
                    TextField(key == "center" ? "中层宽度（mm）" : key + " 面（mm）",value:Binding(get:{values[key] ?? 0},set:{values[key] = $0}),format:.number)
                        .keyboardType(.decimalPad)
                }
                if !error.isEmpty { Text(error).foregroundStyle(.red) }
            }
            .navigationTitle("镜面尺寸")
            .toolbar {
                ToolbarItem(placement:.cancellationAction) { Button("取消") { dismiss() } }
                ToolbarItem(placement:.confirmationAction) { Button("保存") {
                    do { try session.calibrate(values); dismiss() } catch { self.error = error.localizedDescription }
                } }
            }.onAppear { values = session.dimensions }
        }
    }
}

private struct LessonView: View {
    let session: CubeSession
    @State private var chapter = 0

    var body: some View {
        if let course = session.course {
            Picker("课程",selection:$chapter) {
                ForEach(session.lessons.indices,id:\.self) { Text(session.lessons[$0].title).tag($0) }
            }.pickerStyle(.menu).onChange(of:chapter) { _, index in session.lesson(index) }
            Text(course.lesson.title).font(.headline)
            Text(course.lesson.text).font(.subheadline).foregroundStyle(.secondary)
            ReplayView(session:session,item:course).id(chapter)
        }
    }
}

private struct ReplayView: View {
    let session: CubeSession
    @Bindable var item: Walkthrough
    @State private var jump = ""

    var body: some View {
        let total = item.lesson.moves.count
        PuzzleBoard(puzzle:session.puzzle,definition:session.definition,board:item.board,dimensions:session.dimensions)
        Text("\(item.step) / \(total) 步 · " + (item.step == total ? "已到达目标" : "下一步 " + item.lesson.moves[item.step]))
            .font(.subheadline.monospacedDigit()).accessibilityIdentifier("replay-step")
        GlassEffectContainer(spacing:8) {
            HStack(spacing:8) {
                Button("上一步",systemImage:"backward.end") { stopAt(item.step-1) }.labelStyle(.iconOnly).disabled(item.step == 0)
                Button(item.playing ? "暂停" : "播放",systemImage:item.playing ? "pause.fill" : "play.fill") {
                    if item.step == total { session.replay(item,to:0,animate:false) }
                    item.playing.toggle()
                }.buttonStyle(.glassProminent).disabled(total == 0)
                Button("下一步",systemImage:"forward.end") { stopAt(item.step+1) }.labelStyle(.iconOnly).disabled(item.step == total)
                Button("末步",systemImage:"forward.end.fill") { stopAt(total,animate:false) }.labelStyle(.iconOnly).disabled(item.step == total)
            }.buttonStyle(.glass).controlSize(.large)
        }
        HStack {
            Picker("速度",selection:$item.pace) {
                Text("慢速").tag(1.35); Text("标准").tag(0.76); Text("快速").tag(0.34)
            }.pickerStyle(.menu)
            Button("从此步跟练",systemImage:"hand.tap") { item.playing = false; session.practice(item.state) }.buttonStyle(.glass)
        }
        if total > 24 {
            HStack {
                TextField("跳到第几步",text:$jump).keyboardType(.numberPad).textFieldStyle(.roundedBorder)
                Button("跳转") { if let step = Int(jump) { stopAt(step,animate:false); jump = "" } }.buttonStyle(.glass)
                    .disabled(Int(jump).map { !(0...total).contains($0) } ?? true)
            }
        }
        if total > 0 {
            DisclosureGroup("完整公式") { Text(item.lesson.moves.joined(separator:" ")).font(.footnote.monospaced()).textSelection(.enabled) }
        }
        Color.clear.frame(height:0).task(id: PlayKey(active:item.playing,pace:item.pace)) {
            while item.playing && item.step < total {
                do { try await Task.sleep(for:.seconds(item.pace)) } catch { return }
                guard item.playing else { return }
                session.replay(item,to:item.step+1)
            }
            item.playing = false
        }
    }

    private struct PlayKey: Equatable { let active: Bool; let pace: Double }
    private func stopAt(_ target: Int, animate: Bool = true) { item.playing = false; session.replay(item,to:target,animate:animate) }
}

private struct SolverView: View {
    @Bindable var session: CubeSession
    @State private var ink = 0
    @State private var focused = -1
    @State private var budget = 6000
    @State private var accessibleIndex = 1

    private var viewNames: [String] {
        switch session.puzzle.id {
        case "clock": ["正面", "背面"]
        case "sq1": ["上层", "下层"]
        default: session.definition.faces
        }
    }

    var body: some View {
        Picker("录入局面", selection:Binding(get:{session.target},set:{session.setSide($0)})) {
            Text("起点 A").tag(false); Text("目标 B").tag(true)
        }.pickerStyle(.segmented)
        HStack {
            Picker("录入值",selection:$ink) {
                ForEach(session.definition.faces.indices,id:\.self) { index in
                    let face = session.definition.faces[index]
                    let value = session.dimensions[face]?.formatted() ?? ""
                    Text(session.puzzle.id == "mirror" ? face + " · " + value + " mm" : session.definition.labels?[index] ?? face).tag(index)
                }
            }.pickerStyle(.menu)
            if session.puzzle.id != "gearshift" {
                Picker("放大面",selection:$focused) {
                    Text("立体全览").tag(-1)
                    ForEach(viewNames.indices,id:\.self) { Text(viewNames[$0]).tag($0) }
                }.pickerStyle(.menu)
            }
        }
        PuzzleBoard(puzzle:session.puzzle,definition:session.definition,board:session.editBoard,dimensions:session.dimensions,
                    edit:{session.editCell($0,value:ink)},face:focused < 0 ? nil : focused)
            .accessibilityAdjustableAction { direction in
                if direction == .increment { accessibleIndex = min(cellCount, accessibleIndex + 1) }
                if direction == .decrement { accessibleIndex = max(1, accessibleIndex - 1) }
            }
            .accessibilityValue("第 \(accessibleIndex) 格")
            .accessibilityAction(named:"填入所选值") { session.editCell(accessibleIndex-1,value:ink) }
        if session.puzzle.id == "picture" { Text("点中心格可顺时针转动箭头。" ).font(.footnote).foregroundStyle(.secondary) }
        HStack {
            Button("载入练习",action:session.usePracticeState)
            Button("填为复原态") { session.edit(session.definition.solved,trace:"[]") }
        }.buttonStyle(.glass)
        if session.target { Button("复制起点 A") { session.edit(session.a,trace:session.traceA) }.buttonStyle(.glass) }
        if session.puzzle.id.hasPrefix("pg-") {
            Picker("搜索时限",selection:$budget) {
                Text("6 秒").tag(6000); Text("20 秒").tag(20000); Text("60 秒").tag(60000)
            }.pickerStyle(.segmented)
        }
        HStack {
            Button("计算 A → B",systemImage:"sparkle.magnifyingglass") { session.solve(limit:budget) }
                .buttonStyle(.glassProminent).disabled(session.solving)
            if session.solving { Button("取消") { session.cancelSolve(); session.solveMessage = "已取消本次计算。" }.buttonStyle(.glass) }
        }
        if session.solving { ProgressView().accessibilityLabel("正在求解") }
        if !session.solveMessage.isEmpty { Text(session.solveMessage).font(.subheadline).foregroundStyle(.secondary) }
        if let answer = session.answer { ReplayView(session:session,item:answer).id(answer.lesson) }
    }

    private var cellCount: Int {
        if session.puzzle.id == "picture" { return 54 }
        return session.definition.solved.utf8.count
    }
}
