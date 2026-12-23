// Turns a PayNow or PayLah! alert email into a spend, or throws it away.
// Needs BankAlertParser.swift next to it. Foundation only, no network, no logging.
//
// This is typescript/paynow.ts in Swift. That file explains the rules.
// The test suite fails if the two pattern lists drift apart.

import Foundation

public struct PayNowSpend: Equatable, Sendable {
    /// PayLah! transfers and Scan & Pay don't always travel over PayNow.
    public enum Method: String, Sendable { case payNow = "PayNow", payLah = "PayLah!" }
    /// The bank, amount, currency and payee, as for any other alert.
    public let spend: Spend
    public let method: Method
    /// Singapore time, such as "2026-12-10T14:32+08:00". Nil when the email doesn't settle it.
    public let paidAt: String?
    /// The bank's own reference, for spotting duplicates. Don't save it: save `Duplicates.replayKey` instead.
    public let reference: String?
}

public enum PayNowResult: Equatable, Sendable {
    case spend(PayNowSpend)
    case rejected(Rejection)
}

public enum PayNowEmailParser {
    static let maxSubject = 512
    static let maxBody = 8000

    // Sentences that would trip the security gate in every genuine alert.
    static let knownSentences: [String] = [
        #"we\sare\spleased\sto\sconfirm\sthat\sthe\stransaction\swas\scompleted"#,
        #"to\sview\stransaction\sdetails,\splease\slog\s?in\sto\sdigibank"#,
        #"to\sview\syour\stransactions,\slog\s?in\sto\syour\spaylah!\swallet\sand\sselect\s["“”']?history["“”']?\sat\sthe\sbottom\sbar\sof\sthe\shome\spage"#,
    ]

    static let notSent: [String] = [
        #"(?<![a-z])(?:scheduled|future-dated|pending|on hold|payment request|top[ -]?up)(?![a-z])"#,
    ]

    static let notOnePayment: [String] = [
        #"</?(?:!doctype|html|head|body|table|tr|td|div|span|p|br)(?![a-z])"#,
        #"^(?:fwd?|re)\s?:|forwarded message|original message|begin forwarded"#,
    ]

    // Counted. Two of these mean two payments, or one quoted inside another.
    static let lead = #"we\srefer\sto\s(?:your|an?)\s|the\sfollowing\spaynow\stransfer|you\smade\sa\spaynow\stransfer"#

    // PayNow only moves Singapore dollars.
    static let foreign = #"(?<![a-z])(?:(?:us|au|ca|hk|nz|nt|a|c)\$|(?:usd|gbp|eur|aud|cad|nzd|hkd|twd|cny|jpy|krw|myr|idr|thb|php|vnd|inr|chf|rm)(?![a-z]))\s?[0-9]|[£€¥฿₹]\s?[0-9]"#

    // The payee is you: a top-up, or a refund into your own wallet.
    static let own = #"^paylah!\s?wallet|(?:^|\s)(?:account|a/c)(?:\sending|$)"#

    // Digits a bank prints around the payment.
    static let reference = #"(?:transaction\sref|reference\snumber)\s?:\s?(?<ref>[a-z0-9]{12,40})(?![a-z0-9])"#
    static let explained: [String] = [
        #"(?:transaction\sref|reference\snumber)\s?:\s?[a-z0-9]{12,40}(?![a-z0-9])"#,
        #"from\syour\saccount\s?:\s?[^\n]{0,60}?\(-[0-9]{3,6}\)"#,
        #"(?<![a-z])description\s?:\s?[^\n]{0,80}?(?=\n|\sreference\snumber|$)"#,
        #"co\.\sreg\.\sno\.\s?:?\s?[0-9]{9}[a-z](?![a-z0-9])"#,
        #"(?:\(?\+65\)?[ -]?[0-9]{4}|1800[ -]?[0-9]{3})[ -]?[0-9]{4}(?![0-9])"#,
        // A year, as in "April 2022".
        #"(?<![0-9])20[23][0-9](?![0-9])"#,
    ]

    static let months = "jan feb mar apr may jun jul aug sep oct nov dec".split(separator: " ").map(String.init)

    static let macros: [(String, String)] = [
        ("{DATE}", #"(?<day>[0-9]{1,2})\s(?<month>jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}(?:\s(?<year>(?:20)?[0-9]{2})(?![0-9]|[:.][0-9]))?"#),
        ("{CLOCK}", #"(?<hour>[0-9]{1,2})[:.](?<minute>[0-9]{2})(?:\s?(?<half>[ap]m))?(?:\s?\(?sgt\)?)?"#),
        // A name inside a sentence, which can wrap onto a second line.
        ("{NAME}", #"(?<payee>[\s\S]{2,60}?)"#),
        // How the bank found the payee: "(Mobile ending 1234)". Dropped.
        ("{ID}", #"(?:\s?\((?:mobile|uen|nric|fin|nric/fin)(?:\sno\.?)?\s[^()\n]{1,30}\))?"#),
    ]

    static let templates: [(bank: Bank, pattern: String)] = [
        (.dbs, #"we\srefer\sto\s(?:your|an?)\s(?<method>paynow|paylah!)(?:\sscan\s&\spay)?(?:\stransfer)?\sdated\s[0-9]{1,2}\s[a-z]{3,9}(?:\s20[0-9]{2})?\.\swe\sare\spleased\sto\sconfirm\sthat\sthe\stransaction\swas\scompleted\.?\sdate\s&\stime\s?:\s?{DATE},?\s?{CLOCK}\samount\s?:\s?{AMT}\sfrom\s?:\s?[^\n]{2,80}?\sto\s?:\s?{PAYEE}{ID}(?=\n|$|\.?\sif\sunauthorised|\sto\sview\s)"#),
        (.uob, #"you\smade\sa\s(?<method>paynow)\stransfer\sof\s{AMT}\sto\s{NAME}{ID}(?:\son\syour\sa/c\sending\s[0-9]{3,6})?\sat\s{CLOCK},?\s{DATE}(?:,?\son\syour\sa/c\sending\s[0-9]{3,6})?"#),
        (.ocbc, #"the\sfollowing\s(?<method>paynow)\stransfer\shas\sbeen\smade\sto\s{NAME}{ID}(?:\susing\s(?:his/her|his|her|their)\s(?:mobile|nric|fin|uen|unique\sentity\snumber)[^\n]{0,40}?)?\.?\sdate\s?:\s?{DATE}\stime\s?:\s?{CLOCK}\samount\s?:\s?{AMT}"#),
    ]

    private static func compile(_ pattern: String, _ options: NSRegularExpression.Options = .caseInsensitive) -> NSRegularExpression {
        let all = BankAlertParser.macros + macros
        return BankAlertParser.compile(all.reduce(pattern) { $0.replacingOccurrences(of: $1.0, with: $1.1) }, options)
    }

    private static let knownRegex = knownSentences.map { compile($0) }
    private static let notSentRegex = notSent.map { compile($0, []) }
    private static let notOneRegex = notOnePayment.map { compile($0) }
    private static let explainedRegex = explained.map { compile($0) }
    private static let leadRegex = compile(lead)
    private static let foreignRegex = compile(foreign)
    private static let ownRegex = compile(own)
    private static let referenceRegex = compile(reference)
    private static let maskedRegex = compile("x{4}")
    private static let templateRegex = templates.map { (bank: $0.bank, regex: compile($0.pattern)) }

    private static func without(_ list: [NSRegularExpression], _ text: String) -> String {
        list.reduce(text) { $1.stringByReplacingMatches(in: $0, range: NSRange($0.startIndex..., in: $0), withTemplate: " ") }
    }

    private static let singapore: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        // No daylight saving, so always UTC+8.
        calendar.timeZone = TimeZone(secondsFromGMT: 8 * 3600)!
        return calendar
    }()

    private static func readTime(_ found: (String) -> String?, _ receivedAt: Date?) -> String? {
        guard let day = found("day").flatMap({ Int($0) }), let name = found("month"), let index = months.firstIndex(of: name.lowercased()),
              var hour = found("hour").flatMap({ Int($0) }), let minute = found("minute").flatMap({ Int($0) }) else { return nil }
        let half = found("half")?.lowercased()
        // OCBC prints "17:20 PM", so an hour past twelve is left alone.
        if half == "pm", hour < 12 { hour += 12 } else if half == "am", hour == 12 { hour = 0 } else if half == "am", hour > 12 { return nil }
        guard hour <= 23, minute <= 59 else { return nil }

        let printed = found("year").flatMap { Int($0) }
        let years: [Int]
        if let printed {
            years = [printed % 100 + 2000]
        } else if let receivedAt {
            let now = singapore.component(.year, from: receivedAt)
            years = [now, now - 1, now + 1]
        } else {
            return nil
        }
        for year in years {
            let parts = DateComponents(year: year, month: index + 1, day: day, hour: hour, minute: minute)
            guard parts.isValidDate(in: singapore), let paid = singapore.date(from: parts) else { continue } // 31 Nov
            let age = receivedAt.map { $0.timeIntervalSince(paid) } ?? 0
            // Five minutes of clock drift. A guessed year must also be a recent one.
            if age < -300 || (printed == nil && age > 7 * 86400) { continue }
            func two(_ n: Int) -> String { n < 10 ? "0\(n)" : "\(n)" }
            return "\(year)-\(two(index + 1))-\(two(day))T\(two(hour)):\(two(minute))+08:00"
        }
        return nil
    }

    /// `body` is plain text. DBS emails leave out the year, so pass `receivedAt` to get a `paidAt` for them.
    public static func parse(subject: String, body: String, receivedAt: Date? = nil) -> PayNowResult {
        guard subject.utf16.count <= maxSubject, body.utf16.count <= maxBody else { return .rejected(.unrecognised) }
        // Some mail apps draw the table with bars.
        let text = BankAlertParser.normalise(body.replacingOccurrences(of: "|", with: " "))
        let title = BankAlertParser.normalise(subject)
        if BankAlertParser.looksLikeSecurityMessage("\(title)\n\(without(knownRegex, text))") { return .rejected(.security) }
        let all = "\(title)\n\(text)"
        let folded = BankAlertParser.fold(all)
        if BankAlertParser.matchesAny(BankAlertParser.notASpendRegex + notSentRegex, folded) { return .rejected(.notASpend) }
        let whole = NSRange(text.startIndex..., in: text)
        if BankAlertParser.matchesAny(notOneRegex, all) || leadRegex.numberOfMatches(in: text, range: whole) != 1 { return .rejected(.unrecognised) }

        for (bank, regex) in templateRegex {
            guard let match = regex.firstMatch(in: text, range: whole), let matched = Range(match.range, in: text) else { continue }
            func group(_ name: String) -> String? { Range(match.range(withName: name), in: text).map { String(text[$0]) } }
            let around = "\(text[..<matched.lowerBound])\n\(text[matched.upperBound...])"
            if BankAlertParser.tailHoldsCode(without(explainedRegex, "\(title)\n\(around)")) { return .rejected(.security) }
            let payee = (group("payee") ?? "").replacingOccurrences(of: "\n", with: " ")
            if BankAlertParser.matchesAny([ownRegex], payee) { return .rejected(.notASpend) }
            // These banks always print the cents. "SGD 12" means the email was cut short.
            guard let money = BankAlertParser.readMoney(group("cur") ?? "", group("num") ?? "0", bank), money.amount.contains("."), money.currency == "SGD",
                  !BankAlertParser.matchesAny([foreignRegex], all) else { return .rejected(.unclearAmount) }
            let ref = referenceRegex.firstMatch(in: around, range: NSRange(around.startIndex..., in: around))
                .flatMap { Range($0.range(withName: "ref"), in: around) }.map { String(around[$0]) }
            return .spend(PayNowSpend(
                spend: Spend(bank: bank, kind: .transfer, amount: money.amount, currency: money.currency,
                             payee: BankAlertParser.scrubPayee(payee), cardLast4: nil),
                method: group("method")?.lowercased() == "paynow" ? .payNow : .payLah,
                paidAt: readTime(group, receivedAt),
                // "xxxxxxxx1111" is masked, so two payments could share it.
                reference: ref.flatMap { BankAlertParser.matchesAny([maskedRegex], $0) ? nil : $0 }))
        }
        return .rejected(.unrecognised)
    }
}
