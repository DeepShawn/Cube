import SwiftUI
import UniformTypeIdentifiers

struct Score: Codable, Identifiable {
    let id: String
    let puzzle: String
    let player: String
    let mode: String
    let ms: Double
    var penalty: String
    let at: Double
    let scramble: String

    var effective: Double { penalty == "DNF" ? .infinity : ms + (penalty == "+2" ? 2000 : 0) }
    var display: String { effective.isFinite ? timerText(effective / 1000) + (penalty == "+2" ? " +2" : "") : "DNF" }
}

struct ScoreArchive: Codable, FileDocument {
    static let readableContentTypes: [UTType] = [.json]
    var version = 1
    var records: [Score]

    init(records: [Score]) { self.records = records }

    init(configuration: ReadConfiguration) throws {
        guard let data = configuration.file.regularFileContents else { throw CubeError(message:"无法读取成绩。") }
        self = try Self.decode(data)
    }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted,.sortedKeys]
        return FileWrapper(regularFileWithContents:try encoder.encode(self))
    }

    static func decode(_ data: Data) throws -> ScoreArchive {
        guard data.count <= 20 * 1024 * 1024 else { throw CubeError(message:"成绩文件超过 20 MB。") }
        let backup = try JSONDecoder().decode(ScoreArchive.self,from:data)
        guard backup.version == 1 else { throw CubeError(message:"成绩版本无效。") }
        return backup
    }

    private static var url: URL { URL.applicationSupportDirectory.appending(path:"cube-scores.json") }
    static func load() -> [Score] {
        (try? decode(Data(contentsOf:url)))?.records ?? []
    }
    static func save(_ records: [Score]) {
        try? FileManager.default.createDirectory(at:URL.applicationSupportDirectory,withIntermediateDirectories:true)
        try? JSONEncoder().encode(Self(records:records)).write(to:url,options:.atomic)
    }
}

func timerText(_ seconds: Double) -> String {
    guard seconds.isFinite else { return "DNF" }
    let cents = Int(max(0,seconds) * 100)
    return String(format:"%d:%02d.%02d",cents/6000,cents/100%60,cents%100)
}

struct ScoresView: View {
    @Bindable var session: CubeSession
    @State private var scramble: [String] = []
    @State private var inspecting = false
    @State private var inspectionStart: Date?
    @State private var start: Date?
    @State private var elapsed = 0.0
    @State private var penalty = "OK"
    @State private var person = ""
    @State private var everyone = false
    @State private var mode = "all"
    @State private var exporting = false
    @State private var importing = false
    @State private var selected: Score?
    @State private var remove = false

    var body: some View {
        let mine = filtered.filter { $0.player == session.displayPlayer }.sorted { $0.at < $1.at }
        let listed = filtered.filter { everyone || $0.player == session.displayPlayer }.sorted { $0.effective < $1.effective }
        TextField("本地玩家",text:$session.player).textFieldStyle(.roundedBorder).textInputAutocapitalization(.never)
        Text(scramble.joined(separator:" ")).font(.footnote.monospaced()).textSelection(.enabled)
        TimelineView(.periodic(from:.now,by:0.037)) { clock in
            let time = inspectionStart.map { "观察 " + timerText(max(0,15 - clock.date.timeIntervalSince($0))) }
                ?? timerText(start.map{clock.date.timeIntervalSince($0)} ?? elapsed)
            Text(time).font(.system(.largeTitle,design:.rounded).monospacedDigit()).contentTransition(.numericText())
        }
        Toggle("使用 15 秒观察时间",isOn:$inspecting).disabled(start != nil || inspectionStart != nil)
        GlassEffectContainer(spacing:8) {
            HStack {
                Button(start != nil ? "停止" : inspectionStart != nil || !inspecting ? "开始" : "观察",
                       systemImage:start != nil ? "stop.fill" : "play.fill",action:advance)
                    .buttonStyle(.glassProminent)
                Button("换打乱",systemImage:"shuffle",action:newScramble).buttonStyle(.glass)
                    .disabled(start != nil || inspectionStart != nil)
                if inspectionStart != nil { Button("取消") { inspectionStart = nil }.buttonStyle(.glass) }
            }.controlSize(.large)
        }
        Divider().padding(.vertical,4)
        Text("本地成绩").font(.headline)
        Picker("类型",selection:$mode) {
            Text("全部").tag("all"); Text("实物").tag("physical"); Text("虚拟").tag("virtual")
        }.pickerStyle(.segmented)
        Toggle("显示所有本地玩家",isOn:$everyone)
        if mine.count >= 3 {
            Text(averages(mine)).font(.subheadline.monospacedDigit()).foregroundStyle(.secondary)
        }
        if listed.isEmpty { Text("暂无成绩").foregroundStyle(.secondary) }
        LazyVStack(spacing:0) {
            ForEach(listed) { row in
                Button { selected = row } label: {
                    HStack {
                        Text(row.display).monospacedDigit()
                        Spacer()
                        Text(row.player).foregroundStyle(.secondary)
                        Text(row.mode == "physical" ? "实物" : "虚拟").font(.caption).foregroundStyle(.secondary)
                    }.padding(.vertical,11)
                }.buttonStyle(.plain)
                Divider()
            }
        }
        HStack {
            Button("导入",systemImage:"square.and.arrow.down") { importing = true }
            Button("导出",systemImage:"square.and.arrow.up") { exporting = true }
        }.buttonStyle(.glass)
        .fileExporter(isPresented:$exporting,document:ScoreArchive(records:session.scores),contentType:.json,defaultFilename:"cube-scores.json") {
            if case .failure(let error) = $0 { session.notice = error.localizedDescription }
        }
        .fileImporter(isPresented:$importing,allowedContentTypes:[.json]) { result in
            do {
                let url = try result.get(), access = url.startAccessingSecurityScopedResource()
                defer { if access { url.stopAccessingSecurityScopedResource() } }
                let archive = try ScoreArchive.decode(Data(contentsOf:url))
                let puzzles = Set(session.puzzles.map(\.id))
                guard archive.records.allSatisfy({ !$0.id.isEmpty && !$0.player.trimmingCharacters(in:.whitespaces).isEmpty &&
                    puzzles.contains($0.puzzle) && ["physical","virtual"].contains($0.mode) && ["OK","+2","DNF"].contains($0.penalty) &&
                    $0.ms.isFinite && (0...1e12).contains($0.ms) && $0.at.isFinite }) else { throw CubeError(message:"有无法识别的成绩。") }
                var merged = Dictionary(session.scores.map { ($0.id,$0) },uniquingKeysWith:{ _, newest in newest })
                for row in archive.records { merged[row.id] = row }
                session.scores = merged.values.sorted { $0.at < $1.at }
            } catch { session.notice = error.localizedDescription }
        }
        .sheet(item:$selected) { row in
            NavigationStack {
                List {
                    Text(row.scramble).font(.footnote.monospaced()).textSelection(.enabled)
                    Text(Date(timeIntervalSince1970:row.at/1000).formatted(date:.abbreviated,time:.shortened))
                    ForEach(["OK","+2","DNF"],id:\.self) { penalty in
                        Button(penalty) { update(row.id,penalty); selected = nil }
                    }
                    Button("删除成绩",role:.destructive) { remove = true }
                }
                .navigationTitle(row.display)
                .toolbar { ToolbarItem(placement:.cancellationAction) { Button("关闭") { selected = nil } } }
                .confirmationDialog("删除这条本地成绩？",isPresented:$remove) {
                    Button("删除",role:.destructive) { session.scores.removeAll { $0.id == row.id }; selected = nil }
                }
            }.presentationDetents([.medium,.large])
        }
        .onAppear { if scramble.isEmpty { newScramble() } }
    }

    private var filtered: [Score] { session.scores.filter { $0.puzzle == session.puzzle.id && (mode == "all" || $0.mode == mode) } }

    private func advance() {
        let now = Date()
        if let before = start {
            elapsed = now.timeIntervalSince(before)
            start = nil
            session.record("physical",milliseconds:elapsed*1000,scramble:scramble,penalty:penalty,person:person)
        } else if let inspection = inspectionStart {
            let time = now.timeIntervalSince(inspection)
            penalty = time >= 17 ? "DNF" : time >= 15 ? "+2" : "OK"
            inspectionStart = nil
            start = now
            person = session.displayPlayer
        } else if inspecting { inspectionStart = now }
        else { penalty = "OK"; start = now; person = session.displayPlayer }
    }

    private func newScramble() {
        do { scramble = try session.scramble(); elapsed = 0 } catch { session.notice = error.localizedDescription }
    }

    private func update(_ id: String, _ penalty: String) {
        if let index = session.scores.firstIndex(where:{ $0.id == id }) { session.scores[index].penalty = penalty }
    }

    private func averages(_ rows: [Score]) -> String {
        let mean = rows.suffix(3).map(\.effective).reduce(0,+) / 3
        let average = rows.suffix(5).map(\.effective).sorted().dropFirst().dropLast().reduce(0,+) / 3
        return "Mo3 " + timerText(mean/1000) + (rows.count >= 5 ? " · Ao5 " + timerText(average/1000) : "")
    }
}
