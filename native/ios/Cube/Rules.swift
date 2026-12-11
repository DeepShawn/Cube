import Foundation
import JavaScriptCore

struct Puzzle: Decodable, Identifiable, Hashable {
    let id: String
    let name: String
}

struct PuzzleDefinition: Decodable {
    let faces: [String]
    let size: Int
    let solved: String
    let moves: [String]
    let labels: [String]?
    let palette: [String]?
    let scene: PuzzleMesh?
}

struct Lesson: Decodable, Hashable {
    let title: String
    let text: String
    let moves: [String]
    let start: String
    let target: String
}

struct Reference: Decodable {
    let id: String?
    let name: String
    let family: String
    let source: URL?
    let photos: [URL]
}

struct TurnMotion: Decodable {
    var token: String?
    var axis: [Double]?
    var angle: Double?
    var low: Double?
    var high: Double?
    var cuts: [[Double]]?
    var deltas: [Double]?
    var flip: Bool?
    var rig: PuzzleMesh?
}

struct CubeError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

final class Rules {
    private let context: JSContext
    private let api: JSValue
    private var loaded: String?
    private var seeded = false

    static var directory: URL {
        Bundle.main.resourceURL!.appending(path: "generated", directoryHint: .isDirectory)
    }

    static func resource(_ filename: String) throws -> String {
        try String(contentsOf: directory.appending(path: filename), encoding: .utf8)
    }

    init() throws {
        guard let context = JSContext() else { throw CubeError(message: "无法启动本地规则引擎。") }
        context.evaluateScript(try Self.resource("rules.js"))
        guard context.exception == nil, let api = context.objectForKeyedSubscript("CubeRules"), api.isObject else {
            throw CubeError(message: context.exception?.toString() ?? "无法加载本地规则。")
        }
        self.context = context
        self.api = api
        _ = try call("registerIndex", [Self.resource("index.json")])
    }

    private func call(_ function: String, _ arguments: [String]) throws -> JSValue {
        context.exception = nil
        let result = api.invokeMethod(function, withArguments: arguments)
        if let exception = context.exception {
            let message = exception.toString() ?? "规则计算失败。"
            context.exception = nil
            throw CubeError(message: message.replacingOccurrences(of: "^Error: ", with: "", options: .regularExpression))
        }
        guard let result else { throw CubeError(message: "规则引擎没有返回结果。") }
        return result
    }

    func read<T: Decodable>(_ operation: String, _ id: String = "", _ arguments: [String] = []) throws -> T {
        if id.hasPrefix("pg-"), loaded != id {
            _ = try call("registerModel", [Self.resource(id + ".json")])
            loaded = id
        }
        let result = try call("invoke", [operation, id] + arguments)
        guard let object = result.toObject() else { throw CubeError(message: "缺少该型号的规则数据。") }
        let data = try JSONSerialization.data(withJSONObject: object, options: [.fragmentsAllowed])
        return try JSONDecoder().decode(T.self, from: data)
    }

    func apply(_ id: String, _ state: String, _ moves: [String]) throws -> String {
        try read("run", id, [state, Self.encode(moves)])
    }

    func solve(_ id: String, _ a: String, _ b: String, _ traceA: String, _ traceB: String, _ limit: String) throws -> [String] {
        if !seeded && (["333", "222", "mirror", "picture"].contains(id) ||
                       (id.hasPrefix("pg-") && (traceA.isEmpty || traceB.isEmpty))) {
            _ = try call("seedTables", [Self.resource("tables.json")])
            seeded = true
        }
        return try read("solve", id, [a, b, traceA, traceB, limit])
    }

    static func encode<T: Encodable>(_ value: T) throws -> String {
        String(decoding: try JSONEncoder().encode(value), as: UTF8.self)
    }
}
