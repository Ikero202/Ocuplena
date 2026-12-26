import SwiftUI
import WebKit
import Vision
import EventKit
import EventKitUI
import LocalAuthentication
import AuthenticationServices
import UserNotifications

@main
struct Ocuplena: App {
    @Environment(\.scenePhase) private var fase
    @StateObject private var bloqueo = Bloqueo()
    var body: some Scene {
        WindowGroup {
            ZStack {
                Color("Fondo").ignoresSafeArea()
                Pagina().ignoresSafeArea(.container, edges: .bottom)
                if bloqueo.cerrado {
                    ZStack {
                        Color("Fondo").ignoresSafeArea()
                        Button("Desbloquear") { bloqueo.abre() }
                            .buttonStyle(.borderedProminent).controlSize(.large).tint(Color("Marca"))
                    }
                }
            }
            .preferredColorScheme(.light)
            .onChange(of: fase) { _, f in
                if f == .background { bloqueo.cierra() } else if f == .active, bloqueo.cerrado { bloqueo.abre() }
            }
        }
    }
}

/// En la aplicación de negocios, Face ID o el código del iPhone protegen los datos de los clientes.
final class Bloqueo: ObservableObject {
    private let usa = Bundle.main.object(forInfoDictionaryKey: "OcuBloqueo") as? String == "si"
    private var salio = Date.distantPast
    private var pidiendo = false
    @Published var cerrado: Bool
    init() { cerrado = usa && LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) }
    func cierra() { if usa, !cerrado { salio = Date(); cerrado = LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) } }
    func abre() {
        if Date().timeIntervalSince(salio) < 60 { cerrado = false; return }
        guard !pidiendo else { return }
        pidiendo = true
        LAContext().evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Acceda a la agenda de su negocio.") { bien, _ in
            DispatchQueue.main.async { self.pidiendo = false; if bien { self.cerrado = false } }
        }
    }
}

struct Pagina: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> Ventana { Ventana() }
    func updateUIViewController(_ v: Ventana, context: Context) {}
}

final class Ventana: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply, EKEventEditViewDelegate, ASWebAuthenticationPresentationContextProviding {
    private let inicio = URL(string: Bundle.main.object(forInfoDictionaryKey: "OcuInicio") as! String)!
    private var web: WKWebView!
    private var sinRed: UIStackView!
    private let calendario = EKEventStore()
    private var acceso: ASWebAuthenticationSession?

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(named: "Fondo")
        let c = WKWebViewConfiguration()
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = []
        if let u = Bundle.main.url(forResource: "puente", withExtension: "js"), let s = try? String(contentsOf: u, encoding: .utf8) {
            c.userContentController.addUserScript(WKUserScript(source: s, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        c.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "ocu")
        web = WKWebView(frame: view.bounds, configuration: c)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.isOpaque = false
        web.backgroundColor = .clear
        web.allowsBackForwardNavigationGestures = true
        web.navigationDelegate = self
        web.uiDelegate = self
        view.addSubview(web)
        let refresco = UIRefreshControl()
        refresco.addTarget(self, action: #selector(recarga), for: .valueChanged)
        web.scrollView.refreshControl = refresco
        let t = UILabel()
        t.text = "No hay conexión a internet."
        t.font = .preferredFont(forTextStyle: .title3)
        t.textColor = UIColor(named: "Marca")
        var e = UIButton.Configuration.filled()
        e.title = "Volver a intentarlo"
        e.baseBackgroundColor = UIColor(named: "Marca")
        let b = UIButton(configuration: e, primaryAction: UIAction { [weak self] _ in self?.recarga() })
        sinRed = UIStackView(arrangedSubviews: [t, b])
        sinRed.axis = .vertical
        sinRed.spacing = 20
        sinRed.alignment = .center
        sinRed.isHidden = true
        sinRed.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(sinRed)
        NSLayoutConstraint.activate([sinRed.centerXAnchor.constraint(equalTo: view.centerXAnchor), sinRed.centerYAnchor.constraint(equalTo: view.centerYAnchor)])
        web.load(URLRequest(url: inicio))
    }

    @objc private func recarga() {
        if web.url == nil { web.load(URLRequest(url: inicio)) } else { web.reload() }
    }

    private func estado(_ hayRed: Bool) {
        web.scrollView.refreshControl?.endRefreshing()
        web.isHidden = !hayRed
        sinRed.isHidden = hayRed
    }

    private func fuera(_ u: URL) {
        guard ["https", "http", "tel", "mailto"].contains(u.scheme ?? "") else { return }
        UIApplication.shared.open(u)
    }

    // MARK: Inicio de sesión
    private func esAcceso(_ u: URL) -> Bool {
        u.scheme == "https" && (u.host == "accounts.google.com" || u.host == "appleid.apple.com" || (u.host?.hasSuffix(".supabase.co") == true && u.path == "/auth/v1/authorize"))
    }
    /// Google no permite entrar desde una web incrustada: se usa la ventana segura del sistema.
    /// Lo que vuelve no sirve sin la clave que guarda esta aplicación.
    private func entra(_ u: URL) {
        let s = ASWebAuthenticationSession(url: u, callbackURLScheme: Bundle.main.bundleIdentifier) { [weak self] v, _ in
            guard let self else { return }
            self.acceso = nil
            guard let v, let c = URLComponents(url: v, resolvingAgainstBaseURL: false), c.path == "/entrar",
                  var d = URLComponents(url: self.inicio, resolvingAgainstBaseURL: false) else { return self.recarga() }
            d.percentEncodedQuery = "v=\(Int(Date().timeIntervalSince1970))" + (c.percentEncodedQuery.map { "&" + $0 } ?? "")
            d.percentEncodedFragment = c.percentEncodedFragment
            if let x = d.url { self.web.load(URLRequest(url: x)) }
        }
        s.presentationContextProvider = self
        acceso = s
        s.start()
    }
    func presentationAnchor(for s: ASWebAuthenticationSession) -> ASPresentationAnchor { view.window ?? ASPresentationAnchor() }

    // MARK: Navegación
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler d: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = a.request.url, a.targetFrame?.isMainFrame ?? true else { return d(.allow) }
        if a.targetFrame != nil, u.scheme == "https", u.host == inicio.host { return d(.allow) }
        if u.scheme == "about" { return d(.allow) }
        if esAcceso(u) { d(.cancel); return entra(u) }
        if u.scheme == "https", u.host == "ocuplena.com", u.path.hasPrefix("/cita/") { d(.cancel); return traeCita(u) }
        fuera(u)
        d(.cancel)
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url { fuera(u) }
        return nil
    }
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { estado(true) }
    func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { w.scrollView.refreshControl?.endRefreshing() }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) {
        if (e as NSError).code != NSURLErrorCancelled { estado(false) }
    }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }
    func webView(_ w: WKWebView, requestMediaCapturePermissionFor o: WKSecurityOrigin, initiatedByFrame f: WKFrameInfo, type: WKMediaCaptureType, decisionHandler d: @escaping (WKPermissionDecision) -> Void) {
        d(o.host == inicio.host && type == .camera ? .grant : .deny)
    }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler d: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: m, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in d(false) })
        a.addAction(UIAlertAction(title: "Aceptar", style: .default) { _ in d(true) })
        present(a, animated: true)
    }

    // MARK: Lo que pide la web
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage, replyHandler r: @escaping (Any?, String?) -> Void) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.host == inicio.host, let d = m.body as? [String: Any] else { return r(nil, nil) }
        if d["que"] as? String == "recuerda" { return recuerda(d["lista"] as? String ?? "[]", pide: d["pide"] as? Bool ?? false) { r($0, nil) } }
        guard let t = d["datos"] as? String, let b = Data(base64Encoded: t) else { return r(nil, nil) }
        if d["que"] as? String == "qr" {
            DispatchQueue.global(qos: .userInitiated).async {
                let q = VNDetectBarcodesRequest()
                q.symbologies = [.qr]
                try? VNImageRequestHandler(data: b).perform([q])
                let v = q.results?.first?.payloadStringValue
                DispatchQueue.main.async { r(v, nil) }
            }
            return
        }
        r(nil, nil)
        let n = ((d["nombre"] as? String) ?? "ocuplena").replacingOccurrences(of: "/", with: "-")
        if n.hasSuffix(".ics"), let s = String(data: b, encoding: .utf8), cita(s) { return }
        let u = FileManager.default.temporaryDirectory.appendingPathComponent(n)
        guard (try? b.write(to: u)) != nil else { return }
        let h = UIActivityViewController(activityItems: [u], applicationActivities: nil)
        h.popoverPresentationController?.sourceView = view
        h.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        present(h, animated: true)
    }

    /// Recordatorios de las citas: los guarda el iPhone y avisan aunque no haya conexión.
    private func recuerda(_ t: String, pide: Bool, _ fin: @escaping (Bool) -> Void) {
        let c = UNUserNotificationCenter.current()
        let l = (try? JSONSerialization.jsonObject(with: Data(t.utf8))) as? [[String: Any]] ?? []
        func programa(_ si: Bool) {
            c.removeAllPendingNotificationRequests()
            if si {
                for a in l.prefix(60) {
                    guard let id = a["id"] as? String, let ms = a["t"] as? Double, let titulo = a["titulo"] as? String, let texto = a["texto"] as? String else { continue }
                    let s = ms / 1000 - Date().timeIntervalSince1970
                    guard s > 1 else { continue }
                    let n = UNMutableNotificationContent()
                    n.title = titulo
                    n.body = texto
                    n.sound = .default
                    c.add(UNNotificationRequest(identifier: id, content: n, trigger: UNTimeIntervalNotificationTrigger(timeInterval: s, repeats: false)))
                }
            }
            DispatchQueue.main.async { fin(si) }
        }
        if pide {
            c.requestAuthorization(options: [.alert, .sound]) { si, _ in programa(si) }
        } else {
            c.getNotificationSettings { programa($0.authorizationStatus == .authorized) }
        }
    }

    /// La cita llega de ocuplena.com y se abre en el calendario sin salir de la aplicación.
    private func traeCita(_ u: URL) {
        let v = u.pathExtension == "ics" ? u : u.appendingPathExtension("ics")
        URLSession.shared.dataTask(with: v) { [weak self] b, x, _ in
            DispatchQueue.main.async {
                guard let self else { return }
                if (x as? HTTPURLResponse)?.statusCode == 200, let b, let s = String(data: b, encoding: .utf8), self.cita(s) { return }
                self.fuera(u)
            }
        }.resume()
    }

    /// Abre la cita en el calendario del iPhone, ya rellena y con aviso el día antes y dos horas antes.
    private func cita(_ t: String) -> Bool {
        let l = t.replacingOccurrences(of: "\r\n ", with: "").components(separatedBy: .newlines)
        func campo(_ c: String) -> String {
            guard let x = l.first(where: { $0.hasPrefix(c + ":") || $0.hasPrefix(c + ";") }), let i = x.firstIndex(of: ":") else { return "" }
            return String(x[x.index(after: i)...]).replacingOccurrences(of: "\\,", with: ",").replacingOccurrences(of: "\\;", with: ";")
        }
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyyMMdd'T'HHmmss"
        // La hora llega en hora universal (termina en Z) o en hora de Madrid
        func hora(_ x: String) -> Date? {
            f.timeZone = TimeZone(identifier: x.hasSuffix("Z") ? "UTC" : "Europe/Madrid")
            return f.date(from: x.replacingOccurrences(of: "Z", with: ""))
        }
        guard let a = hora(campo("DTSTART")), let z = hora(campo("DTEND")) else { return false }
        let e = EKEvent(eventStore: calendario)
        e.title = campo("SUMMARY")
        e.location = campo("LOCATION")
        e.startDate = a
        e.endDate = z
        e.addAlarm(EKAlarm(relativeOffset: -86400))
        e.addAlarm(EKAlarm(relativeOffset: -7200))
        let v = EKEventEditViewController()
        v.eventStore = calendario
        v.event = e
        v.editViewDelegate = self
        present(v, animated: true)
        return true
    }
    func eventEditViewController(_ c: EKEventEditViewController, didCompleteWith a: EKEventEditViewAction) { c.dismiss(animated: true) }
}
