// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Texte der "Hacker-Abwehr": Orte, Dienste, Aufträge, Angriffe und Ausbau.
type Both = { de: string; en: string };
type Long = { name: Both; text: Both };

export const FW_PLACES: Record<string, Both> = {
  any: { de: "Alle", en: "Any" },
  inet: { de: "Internet", en: "Internet" },
  dmz: { de: "DMZ (alle drei)", en: "DMZ (all three)" },
  srv: { de: "Interne Server (beide)", en: "Internal servers (both)" },
  lan: { de: "Büro", en: "Office" },
  guest: { de: "Gäste-WLAN", en: "Guest Wi-Fi" },
  web: { de: "Webserver", en: "Web server" },
  mail: { de: "Mailserver", en: "Mail server" },
  vpn: { de: "VPN-Zugang", en: "VPN gateway" },
  db: { de: "Datenbank", en: "Database" },
  files: { de: "Dateiserver", en: "File server" },
};
export const FW_SERVICE_NAMES: Record<string, string> = {
  https: "HTTPS", dns: "DNS", smtp: "SMTP", imaps: "IMAPS", ssh: "SSH", smb: "SMB", pg: "PostgreSQL", wg: "WireGuard", rdp: "RDP", telnet: "Telnet", irc: "IRC",
};
export const FW_NEED_TEXTS: Record<string, Long> = {
  shop: { name: { de: "Webshop", en: "Web shop" }, text: { de: "Kundschaft aus dem Internet ruft den Webserver über HTTPS auf.", en: "Customers on the internet open the web server over HTTPS." } },
  surf: { name: { de: "Surfen im Büro", en: "Browsing at the office" }, text: { de: "Die Büro-PCs öffnen Webseiten im Internet (HTTPS).", en: "The office PCs open websites on the internet (HTTPS)." } },
  dns: { name: { de: "Namensauflösung", en: "Name resolution" }, text: { de: "Die Büro-PCs fragen DNS-Server im Internet.", en: "The office PCs ask DNS servers on the internet." } },
  mail: { name: { de: "E-Mails empfangen", en: "Receiving email" }, text: { de: "Fremde Mailserver liefern E-Mails bei unserem Mailserver ab (SMTP).", en: "Other mail servers deliver email to our mail server (SMTP)." } },
  imap: { name: { de: "E-Mails lesen", en: "Reading email" }, text: { de: "Das Büro ruft Postfächer auf dem Mailserver ab (IMAPS).", en: "The office fetches mailboxes from the mail server (IMAPS)." } },
  shopdb: { name: { de: "Bestellungen speichern", en: "Storing orders" }, text: { de: "Der Webserver schreibt in die Datenbank (PostgreSQL).", en: "The web server writes to the database (PostgreSQL)." } },
  files: { name: { de: "Gemeinsame Dateien", en: "Shared files" }, text: { de: "Das Büro arbeitet auf dem Dateiserver (SMB).", en: "The office works on the file server (SMB)." } },
  agency: { name: { de: "Webagentur", en: "Web agency" }, text: { de: "Die Agentur baut den Webserver um und braucht SSH, aber nur für kurze Zeit.", en: "The agency rebuilds the web server and needs SSH, but only for a short time." } },
  vpn: { name: { de: "Homeoffice", en: "Working from home" }, text: { de: "Leute zu Hause wählen sich über WireGuard ein, von wechselnden Adressen.", en: "People at home dial in over WireGuard, from changing addresses." } },
  guest: { name: { de: "WLAN für Gäste", en: "Wi-Fi for guests" }, text: { de: "Gäste dürfen im Internet surfen (HTTPS), sonst nichts.", en: "Guests may browse the internet (HTTPS), nothing else." } },
  mailout: { name: { de: "E-Mails verschicken", en: "Sending email" }, text: { de: "Unser Mailserver stellt E-Mails im Internet zu (SMTP).", en: "Our mail server delivers email to the internet (SMTP)." } },
  vpnfiles: { name: { de: "Dateien im Homeoffice", en: "Files when working from home" }, text: { de: "Wer im VPN ist, arbeitet auf dem Dateiserver (SMB). Die Verbindung kommt vom VPN-Zugang.", en: "Whoever is in the VPN works on the file server (SMB). The connection comes from the VPN gateway." } },
  partner: { name: { de: "Steuerbüro", en: "Tax office" }, text: { de: "Das Steuerbüro liest für kurze Zeit direkt in der Datenbank (PostgreSQL).", en: "The tax office reads directly from the database for a short time (PostgreSQL)." } },
  backup: { name: { de: "Sicherung außer Haus", en: "Off-site backup" }, text: { de: "Der Dateiserver lädt Sicherungen zu genau einem Anbieter hoch (HTTPS).", en: "The file server uploads backups to exactly one provider (HTTPS)." } },
};
export const FW_ATTACK_TEXTS: Record<string, Long> = {
  scan: { name: { de: "Portscan", en: "Port scan" }, text: { de: "Jemand klopft bei den Servern in der DMZ und intern alle möglichen Ports ab.", en: "Someone tries all kinds of ports on the DMZ and internal servers." } },
  worm: { name: { de: "Telnet-Wurm", en: "Telnet worm" }, text: { de: "Ein Wurm sucht Webserver mit offenem Telnet.", en: "A worm looks for web servers with open Telnet." } },
  rdp: { name: { de: "Fernzugriff auf Büro-PCs", en: "Remote access to office PCs" }, text: { de: "Aus dem Internet wird RDP auf den Büro-PCs probiert.", en: "Someone on the internet tries RDP on the office PCs." } },
  dbsteal: { name: { de: "Datenklau", en: "Data theft" }, text: { de: "Fremde fragen die Datenbank direkt aus dem Internet ab.", en: "Strangers query the database directly from the internet." } },
  trojan: { name: { de: "Trojaner im Büro", en: "Trojan at the office" }, text: { de: "Ein verseuchter Büro-PC holt sich per IRC Befehle aus dem Internet.", en: "An infected office PC fetches commands from the internet over IRC." } },
  brute: { name: { de: "Passwörter raten", en: "Guessing passwords" }, text: { de: "Am Webserver werden massenhaft SSH-Passwörter probiert.", en: "Masses of SSH passwords are tried on the web server." } },
  ransom: { name: { de: "Erpressungstrojaner", en: "Ransomware" }, text: { de: "Über SMB soll der Dateiserver von außen verschlüsselt werden.", en: "Attackers want to encrypt the file server from outside over SMB." } },
  flood: { name: { de: "Überlastungsangriff", en: "Flood attack" }, text: { de: "Ein Botnetz überschüttet den Webserver mit HTTPS-Anfragen. Es kommt aus einem festen Netz.", en: "A botnet floods the web server with HTTPS requests. It comes from one fixed network." } },
  sqli: { name: { de: "Präparierte Webanfrage", en: "Crafted web request" }, text: { de: "Sieht aus wie Kundschaft, schleust aber Befehle in den Webshop ein. Regeln helfen hier nicht, nur Technik.", en: "Looks like a customer but injects commands into the web shop. Rules do not help here, only technology." } },
  spam: { name: { de: "Spam-Welle", en: "Wave of spam" }, text: { de: "Ein festes Netz überschüttet den Mailserver mit Spam.", en: "One fixed network floods the mail server with spam." } },
  phish: { name: { de: "Gefälschte E-Mail", en: "Fake email" }, text: { de: "Eine täuschend echte E-Mail lockt das Büro in die Falle. Regeln helfen hier nicht, nur Technik.", en: "A deceptively real email lures the office into a trap. Rules do not help here, only technology." } },
  exfil: { name: { de: "Datenbank fließt ab", en: "Database leaks out" }, text: { de: "Von der Datenbank gehen heimlich Daten ins Internet (HTTPS).", en: "The database secretly sends data to the internet (HTTPS)." } },
  snoop: { name: { de: "Neugierige Gäste", en: "Nosy guests" }, text: { de: "Jemand im Gäste-WLAN sucht nach dem Dateiserver.", en: "Someone on the guest Wi-Fi looks for the file server." } },
  hop: { name: { de: "Sprung zum Dateiserver", en: "Jump to the file server" }, text: { de: "Vom Webserver aus wird der Dateiserver angegriffen (SMB).", en: "The file server is attacked from the web server (SMB)." } },
  hopdb: { name: { de: "Sprung zur Datenbank", en: "Jump to the database" }, text: { de: "Vom Webserver aus wird SSH auf der Datenbank probiert.", en: "SSH on the database is tried from the web server." } },
  vpnforce: { name: { de: "Angriff auf das VPN", en: "Attack on the VPN" }, text: { de: "Ein festes Netz probiert gestohlene VPN-Schlüssel durch.", en: "One fixed network tries out stolen VPN keys." } },
  leak: { name: { de: "Dateien fließen ab", en: "Files leak out" }, text: { de: "Vom Dateiserver gehen Daten an fremde Adressen (HTTPS), nicht zum Anbieter der Sicherung.", en: "The file server sends data to foreign addresses (HTTPS), not to the backup provider." } },
  ghost: { name: { de: "Vergessener Zugang", en: "Forgotten access" }, text: { de: "Ein abgelaufener Zugang wird missbraucht. Ist die alte Regel noch da, kommt der Angriff durch.", en: "Expired access is being abused. If the old rule is still there, the attack gets through." } },
};
export const FW_UPGRADE_TEXTS: Record<string, Long> = {
  slots: { name: { de: "Mehr Regeln", en: "More rules" }, text: { de: "Zwei weitere Plätze in der Regelliste.", en: "Two more places in the rule list." } },
  waf: { name: { de: "Web-Filter", en: "Web filter" }, text: { de: "Hält präparierte Webanfragen auf.", en: "Stops crafted web requests." } },
  ddos: { name: { de: "Lastschutz", en: "Load protection" }, text: { de: "Bremst Überlastungsangriffe.", en: "Slows down flood attacks." } },
  spam: { name: { de: "Mail-Filter", en: "Mail filter" }, text: { de: "Hält Spam und gefälschte E-Mails auf.", en: "Stops spam and fake emails." } },
  mfa: { name: { de: "Zweiter Faktor", en: "Second factor" }, text: { de: "Geratene Passwörter und gestohlene Schlüssel reichen nicht mehr (SSH, RDP, VPN).", en: "Guessed passwords and stolen keys are no longer enough (SSH, RDP, VPN)." } },
  train: { name: { de: "Schulung", en: "Training" }, text: { de: "Das Büro fällt seltener auf Trojaner herein.", en: "The office falls for trojans less often." } },
  ips: { name: { de: "Angriffserkennung", en: "Intrusion prevention" }, text: { de: "Erkennt jeden Angriff, der durch die Regeln kommt, mit etwas Glück.", en: "With some luck it detects any attack that gets past the rules." } },
  backup: { name: { de: "Sicherungen", en: "Backups" }, text: { de: "Geräte erholen sich schneller, Datenbank und Dateiserver nehmen weniger Schaden.", en: "Devices recover faster, database and file server take less damage." } },
  intel: { name: { de: "Aufklärung", en: "Threat intelligence" }, text: { de: "Stufe 1 meldet alle Angriffe des Tages, Stufe 2 auch die Netze dahinter.", en: "Level 1 reports all attacks of the day, level 2 also the networks behind them." } },
  autoban: { name: { de: "Automatische Sperre", en: "Automatic ban" }, text: { de: "Stufe 1 stoppt einen Angriff nach zwei durchgekommenen Verbindungen, Stufe 2 schon nach einer.", en: "Level 1 stops an attack after two connections got through, level 2 after just one." } },
  honeypot: { name: { de: "Köderserver", en: "Honeypot" }, text: { de: "Lockt Portscans und den Telnet-Wurm in eine Falle.", en: "Lures port scans and the Telnet worm into a trap." } },
  segment: { name: { de: "Netztrennung", en: "Network separation" }, text: { de: "Hält Sprünge vom Webserver nach innen und neugierige Gäste auf.", en: "Stops jumps from the web server to the inside and nosy guests." } },
  dlp: { name: { de: "Abflussschutz", en: "Leak protection" }, text: { de: "Erkennt, wenn Datenbank oder Dateiserver heimlich Daten nach draußen schicken.", en: "Notices when the database or file server secretly sends data out." } },
  patch: { name: { de: "Updates", en: "Patching" }, text: { de: "Alle Geräte nehmen je Stufe 15 % weniger Schaden.", en: "All devices take 15 % less damage per level." } },
  spare: { name: { de: "Ersatzgeräte", en: "Spare devices" }, text: { de: "Statt auszufallen läuft ein Gerät mit 40 Zustand weiter. Stufe 1 gilt für die DMZ, Stufe 2 für alle.", en: "Instead of going down, a device keeps running with condition 40. Level 1 covers the DMZ, level 2 everything." } },
  crisis: { name: { de: "Notfallplan", en: "Emergency plan" }, text: { de: "Durchgekommene Angriffe kosten je Stufe ein Viertel weniger Vertrauen.", en: "Attacks that get through cost a quarter less trust per level." } },
  insure: { name: { de: "Cyberversicherung", en: "Cyber insurance" }, text: { de: "Zahlt je durchgekommener Verbindung 2, dann 4 Tsd. €, am Tag höchstens 8, dann 16.", en: "Pays 2, then 4 thousand € per connection that got through, at most 8, then 16 a day." } },
  service: { name: { de: "Servicevertrag", en: "Service contract" }, text: { de: "Bringt jeden Tag fest 3, dann 7, dann 12 Tsd. €.", en: "Brings a fixed 3, then 7, then 12 thousand € every day." } },
  cert: { name: { de: "Sicherheitszertifikat", en: "Security certificate" }, text: { de: "Ein perfekter Tag bringt 5, dann 11 Tsd. € mehr und zusätzliches Vertrauen.", en: "A perfect day brings 5, then 11 thousand € more and extra trust." } },
};
export const FW_UPGRADE_GROUP_TEXTS: Record<string, Both> = {
  wall: { de: "Firewall und Erkennung", en: "Firewall and detection" },
  guard: { de: "Schutz gegen einzelne Angriffe", en: "Protection against single attacks" },
  devices: { de: "Geräte", en: "Devices" },
  office: { de: "Firma und Budget", en: "Company and budget" },
};
