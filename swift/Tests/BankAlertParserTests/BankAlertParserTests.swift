import XCTest
@testable import BankAlertParser

// Runs the same vector files as the TypeScript tests.
final class BankAlertParserTests: XCTestCase {
    private struct Expected: Decodable {
        let bank, kind, amount, currency: String
        let payee, cardLast4: String?
    }
    private struct SpendVector: Decodable { let id, text: String; let hint: String?; let expect: Expected }
    private struct CodeVector: Decodable { let id, text, code: String }
    private struct OtherVector: Decodable { let id, text: String; let hint: String?; let reason: String }

    private static let root = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()

    private func load<T: Decodable>(_ name: String) throws -> [T] {
        let list = try JSONDecoder().decode([T].self, from: Data(contentsOf: Self.root.appendingPathComponent("vectors/\(name).json")))
        XCTAssertFalse(list.isEmpty)
        return list
    }

    func testReadsEverySpend() throws {
        let vectors: [SpendVector] = try load("spends")
        for v in vectors {
            let want = Spend(bank: Bank(rawValue: v.expect.bank)!, kind: Spend.Kind(rawValue: v.expect.kind)!, amount: v.expect.amount,
                             currency: v.expect.currency, payee: v.expect.payee, cardLast4: v.expect.cardLast4)
            XCTAssertEqual(BankAlertParser.parse(v.text, bank: v.hint.flatMap(Bank.init)), .spend(want), v.id)
        }
    }

    func testRejectsEveryOneTimeCode() throws {
        let vectors: [CodeVector] = try load("otp-rejection")
        for v in vectors {
            XCTAssertTrue(v.text.contains(v.code), v.id)
            XCTAssertEqual(BankAlertParser.parse(v.text), .rejected(.security), v.id)
            // Naming the wrong bank can reject a message before its digits are checked.
            for bank in Bank.allCases {
                let result = BankAlertParser.parse(v.text, bank: bank)
                XCTAssertTrue(result == .rejected(.security) || result == .rejected(.unrecognised), v.id)
            }
        }
    }

    func testRejectsEverythingElse() throws {
        let vectors: [OtherVector] = try load("not-a-spend")
        for v in vectors {
            XCTAssertEqual(BankAlertParser.parse(v.text, bank: v.hint.flatMap(Bank.init)), .rejected(Rejection(rawValue: v.reason)!), v.id)
        }
    }

    func testACodePhraseAnywhereRejectsTheWholeAlert() throws {
        let vectors: [SpendVector] = try load("spends")
        for v in vectors {
            let words = v.text.components(separatedBy: " ")
            for phrase in ["OTP 482913", "your code is 482913", "one-time password 482913", "Use 482913 to complete this", "PIN: 482913"] {
                for i in 0...words.count {
                    let text = (words[..<i] + [phrase] + words[i...]).joined(separator: " ")
                    XCTAssertEqual(BankAlertParser.parse(text, bank: v.hint.flatMap(Bank.init)), .rejected(.security), text)
                }
            }
        }
    }

    func testABareCodeNeverReachesTheOutput() throws {
        let vectors: [SpendVector] = try load("spends")
        var accepted = 0
        for v in vectors {
            for code in ["482913", "482 913", "482-913", "4 8 2 9 1 3", "48291376", "7351"] {
                let bare = code.filter(\.isNumber)
                for i in v.text.indices + [v.text.endIndex] {
                    let text = "\(v.text[..<i]) \(code) \(v.text[i...])"
                    guard case .spend(let spend) = BankAlertParser.parse(text, bank: v.hint.flatMap(Bank.init)) else { continue }
                    accepted += 1
                    for field in [spend.amount, spend.payee ?? "", spend.cardLast4 ?? ""] {
                        XCTAssertFalse(field.filter(\.isNumber).contains(bare), text)
                    }
                }
            }
        }
        XCTAssertGreaterThan(accepted, 100)
    }

    // Foundation's regex engine reads the guide's codes pattern too, exactly as printed.
    func testTheShortcutsCodesPatternCatchesEveryOneTimeCode() throws {
        let guide = try String(contentsOf: Self.root.appendingPathComponent("recipes/bank-alerts.md"), encoding: .utf8)
        func pattern(_ name: String) throws -> String {
            let after = try XCTUnwrap(guide.components(separatedBy: "<!-- pattern: \(name) -->\n```text\n").dropFirst().first)
            return try XCTUnwrap(after.components(separatedBy: "\n").first)
        }
        let (emoji, stop) = (try pattern("emoji"), try pattern("codes"))
        let vectors: [CodeVector] = try load("otp-rejection")
        for v in vectors {
            let text = v.text.replacingOccurrences(of: emoji, with: "", options: .regularExpression)
            XCTAssertNotNil(text.range(of: stop, options: .regularExpression), v.id)
        }
        let spends: [SpendVector] = try load("spends")
        // Accents, store numbers and planted codes are stopped on purpose.
        let stopped: Set<String> = ["monzo-short", "uob-store-number", "chase-credit-push"]
        for v in spends where !stopped.contains(v.id) && !v.id.hasPrefix("payee-holds-") {
            let text = v.text.replacingOccurrences(of: emoji, with: "", options: .regularExpression)
            XCTAssertNil(text.range(of: stop, options: .regularExpression), v.id)
        }
    }
}
