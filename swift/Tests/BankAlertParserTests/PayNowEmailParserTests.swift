import XCTest
@testable import BankAlertParser

// Runs the same vector files as the TypeScript tests.
final class PayNowEmailParserTests: XCTestCase {
    private struct Expected: Decodable {
        let bank, kind, amount, currency, method: String
        let payee, paidAt, reference: String?
    }
    private struct SpendVector: Decodable { let id, subject, text: String; let receivedAt: String?; let expect: Expected }
    private struct IgnoredVector: Decodable { let id, subject, text, reason: String }

    private static let root = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()

    private func load<T: Decodable>(_ name: String) throws -> [T] {
        let list = try JSONDecoder().decode([T].self, from: Data(contentsOf: Self.root.appendingPathComponent("vectors/\(name).json")))
        XCTAssertFalse(list.isEmpty)
        return list
    }

    private func date(_ text: String) -> Date { ISO8601DateFormatter().date(from: text)! }

    private func parse(_ v: SpendVector, _ text: String? = nil, subject: String? = nil) -> PayNowResult {
        PayNowEmailParser.parse(subject: subject ?? v.subject, body: text ?? v.text, receivedAt: v.receivedAt.map(date))
    }

    func testReadsEveryPayNowEmail() throws {
        let vectors: [SpendVector] = try load("paynow-spends")
        for v in vectors {
            let spend = Spend(bank: Bank(rawValue: v.expect.bank)!, kind: Spend.Kind(rawValue: v.expect.kind)!, amount: v.expect.amount,
                              currency: v.expect.currency, payee: v.expect.payee, cardLast4: nil)
            let want = PayNowSpend(spend: spend, method: .init(rawValue: v.expect.method)!, paidAt: v.expect.paidAt, reference: v.expect.reference)
            XCTAssertEqual(parse(v), .spend(want), v.id)
        }
    }

    func testIgnoresEverythingElse() throws {
        let vectors: [IgnoredVector] = try load("paynow-ignored")
        for v in vectors {
            XCTAssertEqual(PayNowEmailParser.parse(subject: v.subject, body: v.text), .rejected(Rejection(rawValue: v.reason)!), v.id)
        }
    }

    func testACodePhraseAnywhereRejectsTheWholeEmail() throws {
        let vectors: [SpendVector] = try load("paynow-spends")
        for v in vectors {
            let words = v.text.components(separatedBy: " ")
            for i in 0...words.count {
                let text = (words[..<i] + ["OTP 482913"] + words[i...]).joined(separator: " ")
                XCTAssertEqual(parse(v, text), .rejected(.security), text)
            }
        }
    }

    func testABareCodeNeverReachesTheOutput() throws {
        let vectors: [SpendVector] = try load("paynow-spends")
        var accepted = 0
        for v in vectors {
            // Every third place keeps this quick. The TypeScript tests cover them all.
            for offset in stride(from: 0, through: v.text.count, by: 3) {
                let i = v.text.index(v.text.startIndex, offsetBy: offset)
                guard case .spend(let paid) = parse(v, "\(v.text[..<i]) 482913 \(v.text[i...])") else { continue }
                accepted += 1
                for field in [paid.spend.amount, paid.spend.payee ?? "", paid.paidAt ?? "", paid.reference ?? ""] {
                    XCTAssertFalse(field.filter(\.isNumber).contains("482913"), v.id)
                }
            }
        }
        XCTAssertGreaterThan(accepted, 100)
    }

    func testIncomingMoneyIsNeverLogged() throws {
        let vectors: [SpendVector] = try load("paynow-spends")
        for v in vectors {
            XCTAssertEqual(parse(v, "You have received SGD 5.00 via PayNow.\n" + v.text), .rejected(.notASpend), v.id)
            XCTAssertEqual(parse(v, subject: "You've received a transfer"), .rejected(.notASpend), v.id)
        }
    }

    private func paid(_ amount: String = "12.50", bank: Bank = .dbs, reference: String? = "IP100000000000000003") -> PayNowSpend {
        PayNowSpend(spend: Spend(bank: bank, kind: .transfer, amount: amount, currency: "SGD", payee: nil, cardLast4: nil),
                    method: .payNow, paidAt: nil, reference: reference)
    }

    func testReplayKeysMatchTheTypeScriptOnes() {
        XCTAssertEqual(Duplicates.replayKey(paid()), "9f78b028edc9b9c1")
        XCTAssertEqual(Duplicates.replayKey(paid("012.5", reference: "ip100000000000000003")), Duplicates.replayKey(paid()))
        XCTAssertEqual(Set([paid(), paid("12.51"), paid(bank: .uob), paid(reference: "IP100000000000000004")].map(Duplicates.replayKey)).count, 4)
        XCTAssertNil(Duplicates.replayKey(paid(reference: nil)))
    }

    func testFindsDuplicates() {
        func row(_ time: String, _ amount: String = "12.50", _ currency: String = "SGD", key: String? = nil) -> Logged {
            Logged(amount: amount, currency: currency, at: date("2026-12-10T\(time)+08:00"), key: key)
        }
        let key = Duplicates.replayKey(paid())
        XCTAssertEqual(Duplicates.find(row("14:32:00", key: key), in: [row("14:32:00"), row("09:00:00", key: key)]), .same)
        XCTAssertEqual(Duplicates.find(row("14:32:00", key: key), in: [row("14:31:00", key: "ffffffffffffffff")]), .new)
        XCTAssertEqual(Duplicates.find(row("14:32:00", key: key), in: [row("14:30:00")]), .possible)
        XCTAssertEqual(Duplicates.find(row("14:32:00"), in: [row("14:35:00", "12.5")]), .possible)
        XCTAssertEqual(Duplicates.find(row("14:32:00"), in: [row("14:35:01")]), .new)
        XCTAssertEqual(Duplicates.find(row("14:32:00"), in: [row("14:28:59")]), .new)
        XCTAssertEqual(Duplicates.find(row("14:32:00"), in: [row("14:32:00", "12.05"), row("14:32:00", "12.50", "USD")]), .new)
        XCTAssertEqual(Duplicates.find(row("14:32:00"), in: []), .new)
    }
}
