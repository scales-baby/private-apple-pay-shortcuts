// Has this payment been logged already? Works across Apple Pay taps, bank
// alerts and PayNow emails. One file, Foundation only, no network.
//
// This is typescript/duplicates.ts in Swift. That file explains the rules.

import Foundation

public struct Logged: Equatable, Sendable {
    /// Decimal text, as the parsers return it.
    public let amount: String
    public let currency: String
    /// When it was paid. If that isn't known, when the message arrived.
    public let at: Date
    /// From `Duplicates.replayKey`. Leave it out for taps and card alerts.
    public let key: String?

    public init(amount: String, currency: String, at: Date, key: String? = nil) {
        (self.amount, self.currency, self.at, self.key) = (amount, currency, at, key)
    }
}

public enum Duplicates {
    public enum Match: String, Sendable {
        case new
        /// The same bank reference: safe to skip.
        case same
        /// The same amount at about the same time: ask the person.
        case possible
    }

    public static let windowSeconds: Double = 180

    /// "12", "12.5" and "12.50" are the same money.
    private static func plainAmount(_ amount: String) -> String {
        let parts = amount.split(separator: ".", omittingEmptySubsequences: false).map(String.init)
        let whole = parts[0].replacingOccurrences(of: "^0+(?=[0-9])", with: "", options: .regularExpression)
        let cents = parts.count > 1 ? parts[1] : ""
        return whole + "." + cents + String(repeating: "0", count: max(0, 2 - cents.count))
    }

    /// A short, repeatable stand-in for the bank's reference, so you never have
    /// to save the reference itself. A plain fingerprint, not encryption.
    public static func replayKey(_ paid: PayNowSpend) -> String? {
        guard let reference = paid.reference else { return nil }
        let text = ["v1", paid.spend.bank.rawValue, reference.uppercased(), paid.spend.currency, plainAmount(paid.spend.amount)]
            .map { "\($0.count):\($0)" }.joined()
        let hash = text.unicodeScalars.reduce(UInt64(0xcbf2_9ce4_8422_2325)) { ($0 ^ UInt64($1.value)) &* 0x100_0000_01b3 }
        let hex = String(hash, radix: 16)
        return String(repeating: "0", count: 16 - hex.count) + hex
    }

    public static func find(_ next: Logged, in logged: [Logged], windowSeconds: Double = windowSeconds) -> Match {
        var match = Match.new
        for old in logged {
            // Two references settle it, either way.
            if let a = next.key, let b = old.key {
                if a == b { return .same }
                continue
            }
            guard next.currency == old.currency, plainAmount(next.amount) == plainAmount(old.amount) else { continue }
            // Written so that an unreadable date counts as possible.
            if !(abs(next.at.timeIntervalSince(old.at)) > windowSeconds) { match = .possible }
        }
        return match
    }
}
