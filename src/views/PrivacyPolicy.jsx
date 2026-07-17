"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import Link from "next/link";
import {
  ArrowLeft,
  FileText,
  ShieldCheck,
  Scale,
  Building2,
  Phone,
  ShieldAlert,
} from "lucide-react";
import LanguageSelector from "@/components/layout/LanguageSelector";

const content = {
  en: {
    title: "Privacy Policy",
    subtitle: "Compliance with IT Act 2000 (Section 43A) & DPDP Act 2023",
    lastUpdated: "Last Updated: June 18, 2026",
    backBtn: "Back to Login",
    goBack: "Go Back",
    sections: [
      {
        id: "intro",
        title: "1. Introduction & Scope",
        icon: ShieldCheck,
        content: `PN Annsetu Network Private Limited ("Annsetu", "we", "us", or "our") operates the Annsetu Cold Storage Dashboard. We are committed to protecting the privacy and security of your digital personal data. This Privacy Policy outlines how we collect, process, share, and protect personal data and Sensitive Personal Data or Information (SPDI) in compliance with Section 43A of the Indian Information Technology (IT) Act, 2000, the IT (Reasonable Security Practices and Procedures and Sensitive Personal Data or Information) Rules, 2011 ("SPDI Rules"), and the Digital Personal Data Protection (DPDP) Act, 2023.
        
        Under the DPDP Act 2023, the Cold Storage Operator acts as a "Data Fiduciary" for the onboarding of farmers and vendors, and Annsetu acts as a "Data Processor" processing data on behalf of the Data Fiduciary. For the operator's account details, Annsetu acts as the "Data Fiduciary".`,
      },
      {
        id: "collection",
        title: "2. Personal Data We Collect",
        icon: FileText,
        content: `We only collect digital personal data that is necessary for the performance of our services. This includes:
        • Basic Identity Details: Name, Father's name, gender, category, and photograph.
        • Contact Information: Mobile number, alternative mobile number, and email address.
        • Address Details: Village, town, tehsil, city, district, state, and pin code.
        • Sensitive Personal Data or Information (SPDI): Aadhaar number, PAN number, and detailed Bank Account information (Bank Name, branch, account number, IFSC code, and UPI IDs).
        • Operational Data: Commodity details, quantities (packets, weights), room/rack assignments, and ledger/billing movements.`,
      },
      {
        id: "purpose",
        title: "3. Purpose and Lawful Basis of Processing",
        icon: Scale,
        content: `All processing of digital personal data is carried out strictly based on your explicit, informed, and unambiguous consent under Section 6 of the DPDP Act 2023. The purposes of processing are:
        • Onboarding: Setting up and verifying accounts for operators, farmers, and vendors.
        • Operations: Generating Amad (inbound) receipts, assigning rack spaces, issuing Nikasi (outbound) dispatches, and recording Sauda (deals).
        • Financials: Billing storage rent, computing interest, tracking loans, and adjusting ledger balances.
        • Communications: Sending automated updates, transaction summaries, and legal notices via SMS or email.`,
      },
      {
        id: "security",
        title: "4. Security Practices & SPDI Safeguards",
        icon: Building2,
        content: `In accordance with Section 43A of the IT Act 2000, we maintain reasonable security practices and procedures (RSPP).
        • Encryption: All Sensitive Personal Data (including Aadhaar, PAN, and Bank Details) is encrypted at rest using strong AES-256-GCM encryption before storing in our database.
        • Session Control: Active portal sessions expire automatically after 30 minutes of inactivity to prevent unauthorized access.
        • Access Restrictions: Downstream database access is restricted and audit logs trace all profile views and modifications.`,
      },
      {
        id: "rights",
        title: "5. Rights of Data Principals",
        icon: ShieldAlert,
        content: `As a Data Principal (Farmer, Vendor, or Operator) under the DPDP Act 2023, you have the following statutory rights:
        • Right to Access: You can download a structured summary of all personal data held about you in a machine-readable JSON format directly from your profile settings.
        • Right to Correction and Deletion: You can update inaccurate records or request erasure of your data.
        • Right to Withdraw Consent: You can withdraw consent at any time. Upon request, we will anonymize your identity (replacing your name with "Erased") and purge PAN, Aadhaar, bank records, and contact details from active databases.
        • Right to Grievance Redressal: You can resolve concerns via our Grievance Officer.`,
      },
      {
        id: "retention",
        title: "6. Data Retention & Erasure Policy",
        icon: FileText,
        content: `We retain personal data only as long as necessary to fulfill the operational purpose or comply with statutory requirements under Indian law (e.g. agricultural storage records, tax, and accounting audits).
        
        If you request consent withdrawal or erasure, we anonymize personal fields to preserve the integrity of historic cold storage ledgers and stock logs (retaining transaction volumes, weights, and dates for auditing consistency while breaking links to your identity).`,
      },
      {
        id: "grievance",
        title: "7. Grievance Redressal Officer",
        icon: Phone,
        content: `In compliance with the DPDP Act 2023 and the SPDI Rules, 2011, we have appointed a Grievance Officer to address data protection queries and complaints:
        • Name: Grievance Redressal Officer, Annsetu
        • Email: grievances@annsetu.in
        • Address: PN Annsetu Network Private Limited, Registered Office, India.
        • Response Timeline: We will investigate and respond to all valid grievances within 30 days of receipt.`,
      },
    ],
  },
  hi: {
    title: "गोपनीयता नीति",
    subtitle: "सूचना प्रौद्योगिकी अधिनियम 2000 (धारा 43A) और DPDP अधिनियम 2023 का अनुपालन",
    lastUpdated: "अंतिम अपडेट: 18 जून, 2026",
    backBtn: "लॉगिन पर वापस जाएं",
    goBack: "पीछे जाएं",
    sections: [
      {
        id: "intro",
        title: "1. परिचय और क्षेत्र",
        icon: ShieldCheck,
        content: `पीएन एनसेतु नेटवर्क प्राइवेट लिमिटेड ("एनसेतु", "हम", या "हमारा") एनसेतु कोल्ड स्टोरेज डैशबोर्ड संचालित करता है। हम आपके डिजिटल व्यक्तिगत डेटा की गोपनीयता और सुरक्षा की रक्षा के लिए प्रतिबद्ध हैं। यह गोपनीयता नीति बताती है कि हम भारतीय सूचना प्रौद्योगिकी (आईटी) अधिनियम, 2000 की धारा 43A, आईटी (उचित सुरक्षा अभ्यास और प्रक्रियाएं और संवेदनशील व्यक्तिगत डेटा या सूचना) नियम, 2011 ("SPDI नियम"), और डिजिटल व्यक्तिगत डेटा संरक्षण (DPDP) अधिनियम, 2023 के अनुपालन में व्यक्तिगत डेटा और संवेदनशील व्यक्तिगत डेटा या सूचना (SPDI) को कैसे एकत्र, संसाधित, साझा और सुरक्षित करते हैं।
        
        DPDP अधिनियम 2023 के तहत, कोल्ड स्टोरेज ऑपरेटर किसानों और विक्रेताओं के ऑनबोर्डिंग के लिए "डेटा फिड्यूशियरी" (डेटा ट्रस्टी) के रूप में कार्य करता है, और एनसेतु डेटा फिड्यूशियरी की ओर से डेटा संसाधित करने वाले "डेटा प्रोसेसर" के रूप में कार्य करता है। ऑपरेटर के खाता विवरण के लिए, एनसेतु "डेटा फिड्यूशियरी" के रूप में कार्य करता है।`,
      },
      {
        id: "collection",
        title: "2. व्यक्तिगत डेटा जो हम एकत्र करते हैं",
        icon: FileText,
        content: `हम केवल वही डिजिटल व्यक्तिगत डेटा एकत्र करते हैं जो हमारी सेवाओं के संचालन के लिए आवश्यक है। इसमें शामिल हैं:
        • मूल पहचान विवरण: नाम, पिता का नाम, लिंग, श्रेणी और फोटोग्राफ।
        • संपर्क जानकारी: मोबाइल नंबर, वैकल्पिक मोबाइल नंबर और ईमेल पता।
        • पते का विवरण: गांव, कस्बा, तहसील, शहर, जिला, राज्य और पिन कोड।
        • संवेदनशील व्यक्तिगत डेटा या सूचना (SPDI): आधार संख्या, पैन संख्या, और विस्तृत बैंक खाता जानकारी (बैंक का नाम, शाखा, खाता संख्या, IFSC कोड और UPI आईडी)।
        • परिचालन डेटा: वस्तु विवरण, मात्रा (पैकेट, वजन), कमरा/रैक असाइनमेंट, और बहीखाता/बिलिंग विवरण।`,
      },
      {
        id: "purpose",
        title: "3. प्रसंस्करण का उद्देश्य और कानूनी आधार",
        icon: Scale,
        content: `डिजिटल व्यक्तिगत डेटा का सभी प्रसंस्करण सख्त रूप से DPDP अधिनियम 2023 की धारा 6 के तहत आपकी स्पष्ट, सूचित और स्पष्ट सहमति के आधार पर किया जाता है। प्रसंस्करण के उद्देश्य हैं:
        • ऑनबोर्डिंग: ऑपरेटरों, किसानों और विक्रेताओं के खातों की स्थापना और सत्यापन।
        • संचालन: आमद (इनबाउंड) रसीदें उत्पन्न करना, रैक स्थान आवंटित करना, निकासी (आउटबाउंड) प्रेषण जारी करना और सौदा दर्ज करना।
        • वित्तीय: भंडारण किराया बिलिंग, ब्याज की गणना, ऋण ट्रैकिंग और बहीखाता शेष को समायोजित करना।
        • संचार: एसएमएस या ईमेल के माध्यम से स्वचालित अपडेट, लेनदेन सारांश और कानूनी सूचनाएं भेजना।`,
      },
      {
        id: "security",
        title: "4. सुरक्षा अभ्यास और SPDI सुरक्षा उपाय",
        icon: Building2,
        content: `आईटी अधिनियम 2000 की धारा 43A के अनुसार, हम उचित सुरक्षा प्रथाओं और प्रक्रियाओं (RSPP) को बनाए रखते हैं।
        • एन्क्रिप्शन: डेटाबेस में स्टोर करने से पहले सभी संवेदनशील व्यक्तिगत डेटा (आधार, पैन और बैंक विवरण सहित) को मजबूत AES-256-GCM एन्क्रिप्शन का उपयोग करके सुरक्षित किया जाता है।
        • सत्र नियंत्रण: अनधिकृत पहुंच को रोकने के लिए 30 मिनट की निष्क्रियता के बाद पोर्टल सत्र स्वचालित रूप से समाप्त हो जाते हैं।
        • एक्सेस प्रतिबंध: डेटाबेस तक पहुंच प्रतिबंधित है और ऑडिट लॉग सभी प्रोफाइल देखने और संशोधनों को ट्रैक करते हैं।`,
      },
      {
        id: "rights",
        title: "5. डेटा प्रिंसिपलों के अधिकार",
        icon: ShieldAlert,
        content: `DPDP अधिनियम 2023 के तहत एक डेटा प्रिंसिपल (किसान, विक्रेता या ऑपरेटर) के रूप में, आपके पास निम्नलिखित वैधानिक अधिकार हैं:
        • एक्सेस का अधिकार: आप अपनी प्रोफाइल सेटिंग्स से सीधे मशीन-पठनीय JSON प्रारूप में अपने व्यक्तिगत डेटा का सारांश डाउनलोड कर सकते हैं।
        • सुधार और विलोपन का अधिकार: आप गलत रिकॉर्ड को अपडेट कर सकते हैं या अपना डेटा मिटाने का अनुरोध कर सकते हैं।
        • सहमति वापस लेने का अधिकार: आप किसी भी समय सहमति वापस ले सकते हैं। अनुरोध पर, हम आपकी पहचान को अज्ञात (anonymize) कर देंगे (नाम को "Erased" से बदल देंगे) और सक्रिय डेटाबेस से पैन, आधार, बैंक विवरण और संपर्क विवरण हटा देंगे।
        • शिकायत निवारण का अधिकार: आप हमारे शिकायत अधिकारी के माध्यम से चिंताओं का समाधान कर सकते हैं।`,
      },
      {
        id: "retention",
        title: "6. डेटा प्रतिधारण और विलोपन नीति",
        icon: FileText,
        content: `हम व्यक्तिगत डेटा को केवल तब तक सुरक्षित रखते हैं जब तक परिचालन उद्देश्य को पूरा करने या भारतीय कानून (जैसे कृषि भंडारण रिकॉर्ड, कर और लेखा परीक्षा) के तहत वैधानिक आवश्यकताओं का अनुपालन करने के लिए आवश्यक हो।
        
        यदि आप सहमति वापस लेने या मिटाने का अनुरोध करते हैं, तो हम ऐतिहासिक कोल्ड स्टोरेज बहीखाता और स्टॉक लॉग की अखंडता को बनाए रखने के लिए व्यक्तिगत क्षेत्रों को अज्ञात कर देते हैं (ऑडिटिंग स्थिरता के लिए लेनदेन मात्रा, वजन और तारीखों को बनाए रखते हुए आपकी पहचान से जुड़े लिंक तोड़ देते हैं)।`,
      },
      {
        id: "grievance",
        title: "7. शिकायत निवारण अधिकारी",
        icon: Phone,
        content: `DPDP अधिनियम 2023 और SPDI नियम, 2011 के अनुपालन में, हमने डेटा सुरक्षा प्रश्नों और शिकायतों के समाधान के लिए एक शिकायत अधिकारी नियुक्त किया है:
        • नाम: शिकायत निवारण अधिकारी, एनसेतु
        • ईमेल: grievances@annsetu.in
        • पता: पीएन एनसेतु नेटवर्क प्राइवेट लिमिटेड, पंजीकृत कार्यालय, भारत।
        • प्रतिक्रिया समय: हम प्राप्ति के 30 दिनों के भीतर सभी वैध शिकायतों की जांच करेंगे और उनका जवाब देंगे।`,
      },
    ],
  },
};

export default function PrivacyPolicy() {
  const router = useRouter();
  const locale = useLocale();
  const activeLocale = content[locale] ? locale : "en";
  const t = content[activeLocale];
  const [activeSection, setActiveSection] = useState("intro");

  const scrollToSection = (id) => {
    setActiveSection(id);
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#FAF9F6",
        color: "#1E293B",
        fontFamily: "Inter, system-ui, sans-serif",
      }}
    >
      {/* Sticky Header */}
      <header
        style={{
          position: "sticky",
          top: 0,
          backgroundColor: "rgba(255, 255, 255, 0.8)",
          backdropFilter: "blur(12px)",
          borderBottom: "1px solid #E2E8F0",
          zIndex: 100,
          padding: "12px 24px",
        }}
      >
        <div
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button
              onClick={() => router.back()}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: 4,
                display: "flex",
                alignItems: "center",
                color: "#475569",
              }}
              aria-label={t.goBack}
            >
              <ArrowLeft size={20} />
            </button>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <img
                src="/ann-setu-logo.svg"
                alt="Annsetu"
                style={{ width: 28, height: 28 }}
              />
              <span style={{ fontSize: 16, fontWeight: 800, color: "#054d1d" }}>
                Annsetu
              </span>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <LanguageSelector />
            <Link
              href="/login"
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: "#FFFFFF",
                backgroundColor: "#054d1d",
                padding: "8px 16px",
                borderRadius: 8,
                textDecoration: "none",
              }}
            >
              {t.backBtn}
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Banner */}
      <div
        style={{
          background: "linear-gradient(135deg, #054d1d 0%, #1e5e34 100%)",
          color: "#FFFFFF",
          padding: "48px 24px",
          textAlign: "center",
        }}
      >
        <div style={{ maxWidth: 800, margin: "0 auto" }}>
          <h1
            style={{
              fontSize: "2.25rem",
              fontWeight: 800,
              marginBottom: 12,
              letterSpacing: "-0.025em",
            }}
          >
            {t.title}
          </h1>
          <p
            style={{
              fontSize: "1.1rem",
              color: "#A7F3D0",
              fontWeight: 500,
              marginBottom: 8,
            }}
          >
            {t.subtitle}
          </p>
          <span style={{ fontSize: 12, color: "rgba(255, 255, 255, 0.7)" }}>
            {t.lastUpdated}
          </span>
        </div>
      </div>

      {/* Main Grid */}
      <main
        style={{
          maxWidth: 1200,
          margin: "40px auto",
          padding: "0 24px",
          display: "grid",
          gridTemplateColumns: "280px 1fr",
          gap: 40,
        }}
      >
        {/* Sidebar Index */}
        <aside
          style={{
            position: "sticky",
            top: 100,
            alignSelf: "start",
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          {t.sections.map((sec) => {
            const IconComponent = sec.icon;
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                onClick={() => scrollToSection(sec.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "10px 16px",
                  borderRadius: 10,
                  border: "none",
                  cursor: "pointer",
                  textAlign: "left",
                  fontSize: 13,
                  fontWeight: 600,
                  backgroundColor: isActive ? "#E6F4EA" : "transparent",
                  color: isActive ? "#054d1d" : "#475569",
                  transition: "all 0.2s ease",
                }}
              >
                <IconComponent size={16} />
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {sec.title}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Content Section */}
        <article
          style={{
            backgroundColor: "#FFFFFF",
            borderRadius: 16,
            border: "1px solid #E2E8F0",
            boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.05)",
            padding: 40,
            display: "flex",
            flexDirection: "column",
            gap: 32,
          }}
        >
          {t.sections.map((sec) => {
            const IconComponent = sec.icon;
            return (
              <section
                key={sec.id}
                id={sec.id}
                style={{
                  scrollMarginTop: 100,
                  borderBottom: "1px solid #F1F5F9",
                  paddingBottom: 32,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    marginBottom: 16,
                    color: "#054d1d",
                  }}
                >
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 8,
                      backgroundColor: "#E6F4EA",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <IconComponent size={20} />
                  </div>
                  <h2 style={{ fontSize: 20, fontWeight: 700 }}>{sec.title}</h2>
                </div>
                <div
                  style={{
                    fontSize: 14,
                    lineHeight: 1.8,
                    color: "#475569",
                    whiteSpace: "pre-line",
                  }}
                >
                  {sec.content}
                </div>
              </section>
            );
          })}
        </article>
      </main>
    </div>
  );
}
