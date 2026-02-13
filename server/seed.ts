import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";
import { storage } from "./storage";
import { db } from "./db";
import { users, complianceChecklistItemTemplates } from "@shared/schema";
import { eq, and, isNull } from "drizzle-orm";

interface SeedModule {
  track: "HIPAA" | "OSHA";
  title: string;
  version: string;
  estMinutes: number;
  contentMarkdown: string;
  quiz: { prompt: string; options: string[]; correctIndex: number; explanation: string }[];
}

const libraryModules: SeedModule[] = [
  {
    track: "HIPAA",
    title: "HIPAA Fundamentals for Dental Offices (Privacy + Security Basics)",
    version: "1.0",
    estMinutes: 14,
    contentMarkdown: `# HIPAA Fundamentals for Dental Offices

## Learning objectives
By the end of this module, you will be able to:
- Define PHI and identify it in a dental office
- Explain "Minimum Necessary" and apply it to daily work
- Describe basic privacy and security behaviors expected of all staff
- Recognize common HIPAA risks in front-desk, operatory, imaging, and billing workflows

---

## What HIPAA is (and why dentists get in trouble)
HIPAA exists to protect **patient health information** and to ensure organizations can **prove** they protect it.

In a small dental office, HIPAA problems usually come from:
- **Oversharing** (talking too loudly, discussing treatment publicly)
- **Misdirected messages** (wrong email/text recipient)
- **Weak access control** (shared logins, no screen locks)
- **Vendor sprawl** (new tools handling PHI without controls)

HIPAA compliance is not about being perfect; it's about **consistent, documented safeguards**.

---

## What counts as PHI in a dental office
**PHI (Protected Health Information)** is health information that can identify a person.

In dentistry, PHI commonly includes:
- Patient name + appointment reason (e.g., "root canal consult")
- Treatment notes, perio charting, diagnosis codes
- X-rays, intraoral photos, scans
- Insurance info, claims, EOB details
- Phone number, email, address **when tied to care**

### Quick rule
If it answers either of these, treat it like PHI:
1) "Who is the patient?"
2) "What is happening medically/dentally?"

---

## Minimum Necessary (how to apply it)
**Minimum Necessary** means you access/use/share only what you need for your job.

Dental examples:
- Front desk verifies appointment and insurance — does not need clinical notes
- Assistant prepping a room — may need schedule + procedure type, not full history
- Billing — needs codes and insurance details, not unrelated clinical photos

**Good habit:** Before opening a chart section, ask "Do I need this for what I'm doing right now?"

---

## Daily privacy and security behaviors
- Lock your workstation when stepping away (Win+L or Ctrl+Cmd+Q)
- Use your own login—never share credentials
- Keep monitor screens away from patient view
- Dispose of PHI documents in shred bins
- Close patient records in software when not actively in use
- Use approved communication channels for PHI

---

## Common risk spots in a dental office

### Front desk
- Conversations overheard by waiting patients
- Sign-in sheets revealing visit reasons
- Screens visible to visitors

### Operatory
- Charts or images left on screens between patients
- Conversations about other patients

### Imaging
- Workstations left logged in
- USB drives used to transfer images without encryption

### Billing
- EOBs or claims sent to wrong address
- Faxes to wrong number

---

## Key takeaways
- PHI is everywhere in a dental office—treat it carefully.
- Minimum Necessary limits what you access or share.
- Daily habits (lock screens, own logins, shred bins) prevent most violations.
- When in doubt, treat it as PHI and ask your compliance lead.
`,
    quiz: [
      { prompt: "Which example is most clearly PHI in a dental office?", options: ["A flyer about brushing technique", "A schedule showing patient names and procedure types", "An invoice from an office-supply vendor with no patient names", "A general price list for cleanings"], correctIndex: 1, explanation: "Names tied to procedure/visit context is identifiable health information." },
      { prompt: "\"Minimum Necessary\" means:", options: ["Access only the PHI you need for your job task", "Share PHI freely inside the office", "Only dentists must follow HIPAA rules", "Never disclose PHI to anyone"], correctIndex: 0, explanation: "Minimum Necessary limits access/use/disclosure to what's required." },
      { prompt: "Best practice when leaving a workstation unattended is to:", options: ["Turn off the monitor only", "Lock the screen or log out", "Ask someone to watch it", "Leave it if you'll be back in 2 minutes"], correctIndex: 1, explanation: "Unattended access is a common source of HIPAA violations." },
      { prompt: "A risky behavior at the front desk is:", options: ["Calling a patient's first name", "Discussing diagnosis details in the waiting room", "Scheduling a follow-up visit", "Confirming office hours"], correctIndex: 1, explanation: "Treatment/diagnosis disclosures in public areas create privacy risk." },
      { prompt: "Shared logins are a problem because they:", options: ["Make computers slower", "Prevent accountability and auditability", "Are required by HIPAA", "Increase printer costs"], correctIndex: 1, explanation: "Unique user IDs support accountability and investigations." },
      { prompt: "If you're unsure whether something is PHI, you should:", options: ["Assume it's fine", "Treat it as PHI and ask the compliance lead if needed", "Post it to a group chat for advice", "Ask the patient later"], correctIndex: 1, explanation: "Default to protecting information when uncertain." },
      { prompt: "Which is the strongest proof of training during an audit?", options: ["A verbal statement from the owner", "A dated completion log tied to the staff member and module version", "A poster in the break room", "A policy binder with no signatures"], correctIndex: 1, explanation: "Auditors want objective records: who, what version, and when." },
      { prompt: "A common HIPAA failure in small practices is:", options: ["Using too many paper charts", "Misdirected emails/texts and accidental disclosures", "Having a receptionist", "Scheduling too many appointments"], correctIndex: 1, explanation: "Wrong-recipient communications cause many reportable incidents." },
    ],
  },
  {
    track: "HIPAA",
    title: "HIPAA Privacy Rule in Dentistry (Permitted Uses, Disclosures, and Patient Rights)",
    version: "1.0",
    estMinutes: 16,
    contentMarkdown: `# HIPAA Privacy Rule in Dentistry

## Learning objectives
You will learn to:
- Explain when PHI can be used/disclosed for treatment, payment, and operations (TPO)
- Apply privacy habits in front-desk, hallway, and operatory settings
- Recognize key patient rights related to their records
- Avoid common disclosure mistakes with family members and vendors

---

## The core idea
The Privacy Rule controls **how PHI can be used or disclosed**.

Most day-to-day dental disclosures fall into:
- **Treatment**: coordinating care (referrals, specialists)
- **Payment**: insurance claims, billing
- **Operations**: quality improvement, training, internal management

Some disclosures require **written authorization** (often marketing-related).

---

## High-risk disclosure zones in a dental office
### 1) Waiting room and front desk
- Speak quietly
- Avoid discussing treatment plans or diagnoses publicly
- Consider a private area for sensitive billing issues

### 2) Hallways/operatories
- Don't discuss identifiable cases where others can hear
- Close doors when discussing sensitive information

### 3) Printed materials
- Don't leave schedules, superbills, or charts visible
- Retrieve printouts immediately

---

## Patient rights (what staff should know)
Patients commonly have the right to:
- **Access** their records (follow office procedure)
- Request an **amendment** (office must respond via process)
- Request **confidential communications** (reasonable requests)

You do not need to be a lawyer—your job is to **follow the office process** and escalate requests appropriately.

---

## Family members and identity verification
A frequent mistake is assuming a spouse/parent can receive details.

Safer approach:
- Verify identity
- Confirm the patient has authorized disclosures to that person (per office policy)
- Provide only what is appropriate under policy

---

## Dental scenarios
### Scenario A: Referral to an oral surgeon
Sharing treatment info with the surgeon for care coordination is permitted (Treatment).

### Scenario B: Insurance claim
Sending necessary codes and info to the insurer is permitted (Payment).

### Scenario C: Patient testimonial for website
Requires written HIPAA authorization for marketing use.

---

## Key takeaways
- Most dental PHI use falls under TPO—but follow office procedures.
- Public areas are high-risk zones for incidental disclosures.
- Verify identity and authorization before sharing with family.
- When unsure, follow the process and escalate.
`,
    quiz: [
      { prompt: "Which disclosure is generally permitted under HIPAA without special authorization?", options: ["Sending a patient's story to a marketing agency", "Sharing treatment information with a specialist for referral", "Posting a patient's photo online to promote whitening", "Selling a patient list to another business"], correctIndex: 1, explanation: "Treatment-related disclosures are commonly permitted (TPO)." },
      { prompt: "A patient requests a copy of their dental records. The best response is to:", options: ["Refuse because records belong to the practice", "Follow the office's records request process and verify identity", "Only provide if the patient pays cash", "Only provide to family members"], correctIndex: 1, explanation: "Patients have access rights; identity verification and procedure matter." },
      { prompt: "The riskiest front desk behavior is:", options: ["Calling a first name", "Discussing diagnosis/procedure details in the waiting area", "Scheduling a follow-up visit", "Confirming office hours"], correctIndex: 1, explanation: "Public diagnosis discussion is an avoidable disclosure." },
      { prompt: "Confidential communications requests (e.g., call only a certain number) should be:", options: ["Ignored unless the patient is a VIP", "Accommodated when reasonable and documented per policy", "Always refused", "Handled verbally without documentation"], correctIndex: 1, explanation: "Reasonable requests should be accommodated and recorded." },
      { prompt: "A spouse calls asking about treatment details. The safest first step is:", options: ["Provide details because they are family", "Verify authorization/permission and identity before disclosing", "Share everything except diagnosis", "Email records immediately"], correctIndex: 1, explanation: "Do not assume family authorization; verify first." },
      { prompt: "Posting a patient testimonial with identifying information usually requires:", options: ["No permission", "Written HIPAA authorization for that disclosure", "Only verbal permission", "A staff vote"], correctIndex: 1, explanation: "Marketing disclosures typically require written authorization." },
      { prompt: "A safer alternative for sensitive billing discussions is:", options: ["Talking louder", "Moving to a private area or limiting details", "Asking other patients to leave", "Texting details unencrypted"], correctIndex: 1, explanation: "Privacy-friendly methods reduce incidental disclosure." },
      { prompt: "If a patient asks to amend their record, the office should:", options: ["Delete the original record", "Follow the amendment process and document the outcome", "Refuse all amendments", "Only accept amendments verbally"], correctIndex: 1, explanation: "Amendments require a documented workflow; originals aren't simply deleted." },
    ],
  },
  {
    track: "HIPAA",
    title: "HIPAA Security Rule (Safeguards for Dental Offices: Admin, Physical, Technical)",
    version: "1.0",
    estMinutes: 18,
    contentMarkdown: `# HIPAA Security Rule for Dental Offices

## Learning objectives
You will be able to:
- Distinguish administrative, physical, and technical safeguards
- Apply least privilege and safe workstation behavior
- Recognize device and backup risks in dental workflows
- Identify early warning signs of account compromise or malware

---

## What the Security Rule protects
The Security Rule focuses on **electronic PHI (ePHI)**.
In dental offices, ePHI is present in:
- Practice management systems
- Imaging systems and workstations
- Cloud backups
- Email systems
- Scanners and multi-function printers

---

## Administrative safeguards (process + management)
Administrative safeguards include:
- Assigning a **security officer** or responsible lead
- Training workforce regularly
- Having an incident response process
- Performing risk analysis and managing risk

### Practical office actions
- New hires receive security training quickly
- Access is removed when staff leave
- Vendor access is documented and controlled

---

## Physical safeguards (your environment)
Physical safeguards include:
- Keeping monitors away from public view
- Securing network gear / server closets
- Protecting paper printouts containing ePHI
- Safe device disposal (old PCs, drives)

---

## Technical safeguards (systems + controls)
Technical safeguards include:
- Unique user IDs
- Strong authentication (MFA where possible)
- Role-based access (least privilege)
- Audit logs
- Encryption (where feasible)
- Automatic logoff

---

## Dental-specific risks
### Imaging workstations
X-rays, scans, and images can be PHI—protect workstations like you protect charts.

### Shared operatories
Staff switching rooms — lock screens and log out.

### Backups
Backups often contain everything. Treat backups as highly sensitive and restrict access.

### Email compromise
If an email account is compromised, attackers can:
- Reset passwords
- Access patient records
- Send phishing to contacts

---

## Key takeaways
- The Security Rule covers ePHI across systems, devices, and processes.
- Safeguards are administrative, physical, and technical—all are needed.
- Least privilege and strong authentication are foundational.
- Dental-specific risks (imaging, shared operatories, backups) require attention.
`,
    quiz: [
      { prompt: "Which is a technical safeguard?", options: ["A written incident response policy", "Unique user IDs and role-based access in the practice system", "A locked supply cabinet", "Staff training posters"], correctIndex: 1, explanation: "Access controls/unique IDs are technical safeguards." },
      { prompt: "Least privilege means:", options: ["Everyone gets admin access to avoid delays", "Users get the minimum access needed to perform their role", "Only dentists can access any ePHI", "No one can access records"], correctIndex: 1, explanation: "Least privilege reduces misuse and limits exposure." },
      { prompt: "Why are audit logs important?", options: ["They speed up computers", "They provide evidence of access and help detect inappropriate activity", "They replace passwords", "They encrypt emails automatically"], correctIndex: 1, explanation: "Logs support investigations and demonstrate oversight." },
      { prompt: "Which is a physical safeguard example?", options: ["Assigning a security officer", "Positioning screens away from public view and locking server/network areas", "Using a strong password policy", "Running annual training"], correctIndex: 1, explanation: "Physical protections involve the workspace and equipment security." },
      { prompt: "Backups should be protected because:", options: ["They are never accessed", "They often contain large amounts of ePHI and can be targeted or leaked", "They reduce printer costs", "HIPAA doesn't apply to backups"], correctIndex: 1, explanation: "Backups are high-value data stores and must be controlled." },
      { prompt: "A suspicious login alert on an admin account should be treated as:", options: ["Normal", "A security red flag to report immediately", "Only an IT issue next month", "Not relevant in small offices"], correctIndex: 1, explanation: "Admin compromise can lead to broad access and rapid damage." },
      { prompt: "Automatic logoff is useful because it:", options: ["Deletes files", "Prevents unauthorized access when someone walks away", "Blocks all phishing", "Removes need for passwords"], correctIndex: 1, explanation: "It reduces unattended session risk." },
      { prompt: "A strong security practice for work accounts is:", options: ["Sharing passwords to help coworkers", "Using MFA and unique passwords", "Using the same password everywhere", "Storing passwords in plain text notes"], correctIndex: 1, explanation: "MFA + unique passwords reduces account takeover risk." },
    ],
  },
  {
    track: "HIPAA",
    title: "Incident Response & Breach Handling (Dental Office Playbook)",
    version: "1.0",
    estMinutes: 16,
    contentMarkdown: `# Incident Response & Breach Handling

## Learning objectives
You will learn to:
- Recognize incidents vs. confirmed breaches
- Follow the first-response steps to contain and report
- Document key facts an office needs for decisions
- Avoid "covering up" mistakes (which increases risk)

---

## Incident vs breach (plain language)
- **Incident:** Something happened that *could* involve PHI (lost device, wrong email, suspicious access).
- **Breach:** An impermissible use/disclosure of unsecured PHI that is not allowed under HIPAA, unless it can be shown the risk is low.

Your job is not to decide "breach or not." Your job is to **report quickly**.

---

## First 60 minutes: what to do
1) **Contain**
   - Stop further exposure (disconnect device, recall email, disable account if instructed)
2) **Notify**
   - Tell your designated privacy/security lead immediately
3) **Preserve**
   - Don't delete evidence (emails, logs). Take screenshots if needed.
4) **Document**
   - What happened, when, who, what PHI might be involved

---

## Common dental incidents
- Email sent to wrong patient
- Text with treatment details sent to wrong number
- Laptop/phone lost (especially if used for patient communication)
- Ransomware on imaging workstation
- Suspicious login to practice management portal

---

## Documentation checklist
Capture:
- Date/time discovered
- How it was discovered
- Systems involved
- Type of PHI (names, treatment details, insurance)
- Approximate number of patients
- Containment actions taken

---

## What not to do
- Do not delete emails to "hide" mistakes
- Do not delay reporting
- Do not contact the wrong recipient aggressively—follow the office plan

---

## Key takeaways
- Report fast. Early containment prevents larger incidents.
- Keep evidence. Document facts.
- Use the office process. Don't improvise.
`,
    quiz: [
      { prompt: "An incident is best described as:", options: ["Only events confirmed as breaches", "Any event that could affect PHI, even if not confirmed", "Only physical break-ins", "Only malware infections"], correctIndex: 1, explanation: "Incidents include potential exposures that require investigation." },
      { prompt: "First priority after discovering PHI may have been sent to the wrong recipient is:", options: ["Ignore it", "Contain/mitigate, notify the lead, and document", "Delete your sent email", "Ask the patient to forgive you"], correctIndex: 1, explanation: "Containment + reporting + documentation is the correct order of operations." },
      { prompt: "Why is preserving evidence important?", options: ["It's only for large organizations", "It supports investigation and accurate decision-making", "It makes the incident worse", "It prevents phishing forever"], correctIndex: 1, explanation: "You need facts and logs to determine scope and mitigation." },
      { prompt: "Ransomware suspected on an imaging computer: best immediate action is to:", options: ["Keep using it", "Disconnect from network and notify the incident lead", "Pay immediately", "Delete random files"], correctIndex: 1, explanation: "Isolation can prevent spread; then follow the plan." },
      { prompt: "A staff member delays reporting a misdirected text because they're embarrassed. This is risky because:", options: ["It's not risky", "Delay reduces containment options and increases harm", "Auditors don't care", "It helps privacy"], correctIndex: 1, explanation: "Delay can worsen exposure and reduces response effectiveness." },
      { prompt: "A lost encrypted laptop generally indicates:", options: ["Higher risk than an unencrypted laptop", "Lower probability of compromise than an unencrypted laptop", "It can't be an incident", "It automatically requires public notification"], correctIndex: 1, explanation: "Encryption can reduce likelihood of compromise." },
      { prompt: "During incident documentation, the most important details include:", options: ["Who is to blame", "What happened, when, systems involved, and what PHI may be affected", "Office gossip", "Patient opinions"], correctIndex: 1, explanation: "Facts and scope are needed for response decisions." },
      { prompt: "When unsure whether something is a breach, staff should:", options: ["Decide privately", "Report through the office incident process promptly", "Wait until the end of the week", "Ask patients what they want"], correctIndex: 1, explanation: "Reporting triggers proper review and response." },
    ],
  },
  {
    track: "HIPAA",
    title: "Secure Communications (Email, Texting, Photos, Patient Messaging)",
    version: "1.0",
    estMinutes: 14,
    contentMarkdown: `# Secure Communications in a Dental Office

## Learning objectives
You will learn to:
- Reduce HIPAA risk when emailing, texting, and messaging patients
- Identify what not to put in SMS and email subject lines
- Avoid wrong-recipient disclosures
- Apply safe practices for photos and attachments

---

## Core rule
Use **approved channels** for PHI.
If you must communicate over a channel that might not be secure, **minimize PHI** and follow office policy.

---

## Texting (SMS)
### Safer
- "Please call our office regarding your appointment."
- "Reminder: you have an appointment tomorrow at 2 PM."

### Risky
- "Your root canal on #14 is scheduled; take antibiotics."
- Sending photos/scans via normal SMS

Why? Normal SMS may not provide security controls, and wrong-number mistakes happen.

---

## Email
### Best practices
- Double-check recipients (especially autocomplete)
- Avoid PHI in subject lines
- Use secure attachments and approved sharing tools
- Don't forward patient info to personal email

---

## Photos and imaging
Dental photos can identify a patient (labels, metadata, unique features).

- Use office-approved apps/tools
- Don't store clinical photos on personal devices
- Don't upload images to personal cloud accounts

---

## Wrong recipient prevention checklist
Before sending anything with PHI:
- Verify recipient address/number
- Confirm patient preferences and identity verification
- Limit details to what is necessary

---

## Key takeaways
- Use approved channels.
- Double-check recipients.
- Minimize PHI in messages.
- Clinical photos are PHI—treat them accordingly.
`,
    quiz: [
      { prompt: "A safer text to a patient is:", options: ["\"Your root canal on #14 is confirmed\"", "\"Please call our office regarding your appointment\"", "\"Your insurance was denied for the extraction\"", "\"Attached is your full treatment plan\""], correctIndex: 1, explanation: "Limiting clinical detail in SMS reduces risk." },
      { prompt: "Before sending an email with PHI, you should:", options: ["Use autocomplete without checking", "Double-check the recipient and avoid PHI in the subject line", "Forward to your personal email for backup", "CC all staff"], correctIndex: 1, explanation: "Verification and minimizing subject-line PHI are best practices." },
      { prompt: "Clinical photos stored on a personal phone are risky because:", options: ["Phones are too small", "Personal devices lack office security controls and could be lost", "Patients don't like photos", "It's faster"], correctIndex: 1, explanation: "Personal devices increase exposure risk." },
      { prompt: "The best response if you realize an email was sent to the wrong patient:", options: ["Do nothing", "Notify the privacy/compliance lead immediately", "Wait to see if the patient notices", "Send a follow-up apology and move on"], correctIndex: 1, explanation: "Wrong-recipient disclosures should be reported for proper response." },
      { prompt: "PHI in email subject lines is risky because:", options: ["It makes the email longer", "Subject lines may be visible in previews and aren't always encrypted", "Subject lines improve deliverability", "It's required by HIPAA"], correctIndex: 1, explanation: "Subject lines can be exposed in previews and notifications." },
      { prompt: "Sending patient X-rays via unencrypted personal email is:", options: ["Acceptable if fast", "A HIPAA risk; use approved secure channels", "Only a problem in hospitals", "Encouraged for convenience"], correctIndex: 1, explanation: "Unencrypted channels for imaging create exposure risk." },
      { prompt: "A patient requests communication only via a specific phone number. You should:", options: ["Ignore the request", "Accommodate the request and document it per policy", "Tell them it's not your problem", "Only accommodate VIPs"], correctIndex: 1, explanation: "Reasonable confidential communication requests should be honored." },
      { prompt: "When texting appointment reminders, a safe practice is:", options: ["Include full diagnosis details", "Limit to date/time and a callback instruction", "Send to all contacts in the phone", "Include insurance information"], correctIndex: 1, explanation: "Minimal information reduces risk in non-secure channels." },
    ],
  },
  {
    track: "OSHA",
    title: "OSHA Dental Safety Foundations (Regulatory Overview + Safety Culture)",
    version: "1.0",
    estMinutes: 12,
    contentMarkdown: `# OSHA Dental Safety Foundations

## Learning objectives
You will learn to:
- Explain why OSHA applies to dental offices
- Identify the most common workplace hazards in dentistry
- Describe the basic elements of a safety culture
- Recognize your rights and responsibilities under OSHA

---

## Why OSHA matters for dental offices
OSHA (Occupational Safety and Health Administration) sets standards to keep workers safe.
Dental offices face specific risks:
- Bloodborne pathogen exposure (sharps, splashes)
- Chemical hazards (disinfectants, sterilants)
- Ergonomic strain (posture, repetitive motion)

OSHA inspections can happen. Being prepared is better than reacting.

---

## Core OSHA obligations for dental employers
- Maintain a safe workplace
- Provide training on hazards
- Provide PPE at no cost
- Keep required records (injury logs, training records)
- Display the OSHA poster

---

## Staff rights under OSHA
- Report hazards without fear of retaliation
- Access training and safety information
- Request an OSHA inspection if concerned

---

## Safety culture in a dental office
A good safety culture means:
- Hazards are reported and addressed
- Training is regular and documented
- Near-misses are treated as learning opportunities
- Staff feel safe raising concerns

---

## Key takeaways
- OSHA protects dental workers from real hazards.
- Training and documentation are essential.
- Everyone has a role in safety—report, train, improve.
`,
    quiz: [
      { prompt: "OSHA standards primarily exist to:", options: ["Increase billing efficiency", "Prevent workplace injuries and exposures", "Replace dental board rules", "Reduce patient wait time"], correctIndex: 1, explanation: "OSHA focuses on worker safety and hazard reduction." },
      { prompt: "A common dental workplace hazard is:", options: ["Coal dust exposure", "Sharps injuries", "Construction crane accidents", "Snow removal injuries"], correctIndex: 1, explanation: "Sharps are a routine dental risk." },
      { prompt: "If a staff member notices a hazard, they should:", options: ["Ignore it to avoid conflict", "Report it through the office safety process", "Wait until the end of the year", "Tell patients"], correctIndex: 1, explanation: "Reporting enables corrections before injuries occur." },
      { prompt: "A strong safety culture means:", options: ["Blaming staff when incidents happen", "Encouraging reporting and fixing hazards", "Skipping documentation", "Avoiding training"], correctIndex: 1, explanation: "Open reporting and improvements reduce harm." },
      { prompt: "Near-miss reporting helps because it:", options: ["Is only required in hospitals", "Identifies hazards before someone is hurt", "Eliminates the need for PPE", "Replaces inspections"], correctIndex: 1, explanation: "Near misses are early warning signs." },
      { prompt: "PPE is used primarily to:", options: ["Look professional", "Protect workers from hazards like blood and chemicals", "Replace hand hygiene", "Reduce cleaning time"], correctIndex: 1, explanation: "PPE is a barrier against exposure." },
      { prompt: "After any injury, best practice is to:", options: ["Keep it secret", "Document and follow the incident/exposure procedure", "Wait to see if it gets worse", "Post about it online"], correctIndex: 1, explanation: "Documentation and response procedures protect staff and the practice." },
      { prompt: "In a small dental office, OSHA training is usually managed by:", options: ["Only the newest employee", "A designated office safety lead/manager", "Patients", "No one"], correctIndex: 1, explanation: "Small practices typically designate responsibility for compliance." },
    ],
  },
  {
    track: "OSHA",
    title: "Bloodborne Pathogens (Sharps Safety + Exposure Response in Dentistry)",
    version: "1.0",
    estMinutes: 18,
    contentMarkdown: `# Bloodborne Pathogens in Dentistry

## Learning objectives
You will learn to:
- Apply standard precautions consistently
- Handle sharps safely and dispose correctly
- Follow steps after an exposure (needlestick/splash)
- Understand the purpose of the Exposure Control Plan

---

## Why this matters
Dental work frequently involves blood and sharp instruments. Safe procedures prevent exposures.

---

## Standard precautions
Treat all blood and certain body fluids as potentially infectious.

Core behaviors:
- Proper glove use and hand hygiene
- Use eye protection/face shields where splash risk exists
- Safe instrument handling

---

## Sharps safety rules
- Dispose sharps **immediately** in approved sharps containers
- Do not overfill sharps containers
- Avoid recapping; if recapping is required, use a **one-handed** technique or safety device
- Never leave sharps on trays where someone can be stuck

---

## If exposure occurs
1) Wash/flush immediately (soap/water for skin; flush eyes/mucous membranes)
2) Report immediately to the designated lead
3) Follow the office post-exposure process
4) Document what happened (device, patient context, circumstances)

---

## Exposure Control Plan
A written plan describing:
- How the office prevents exposure
- PPE requirements
- Sharps controls
- Training
- What to do after exposure

---

## Key takeaways
- Sharps safety is a daily behavior, not a special event.
- Report exposures immediately.
- Follow the plan and document.
`,
    quiz: [
      { prompt: "After a needlestick injury, the safest action is to:", options: ["Finish the patient and report later", "Wash/flush immediately and report per protocol", "Ignore it if it didn't bleed", "Cover it with a bandage and go home"], correctIndex: 1, explanation: "Immediate washing and reporting supports timely evaluation and treatment." },
      { prompt: "Used needles should be disposed:", options: ["In regular trash", "Immediately in an approved sharps container", "In a cup until end of day", "After recapping with two hands"], correctIndex: 1, explanation: "Immediate sharps disposal reduces accidental sticks." },
      { prompt: "Recapping needles is:", options: ["Encouraged", "Generally avoided; if required, use one-handed technique or safety device", "Required for all procedures", "Only allowed by dentists"], correctIndex: 1, explanation: "Recapping increases risk; safer methods are used if unavoidable." },
      { prompt: "Standard precautions mean:", options: ["Only treat known positive patients as risky", "Treat all blood and certain body fluids as potentially infectious", "PPE is optional", "Hand hygiene is unnecessary with gloves"], correctIndex: 1, explanation: "Assume infectious risk to reduce exposure." },
      { prompt: "Sharps containers should be:", options: ["Overfilled to reduce waste", "Near point of use and not overfilled", "Stored on the floor", "Kept far from operatories"], correctIndex: 1, explanation: "Convenient placement and avoiding overfill reduces injury risk." },
      { prompt: "Gloves should be changed:", options: ["Only at the end of the day", "Between patients and when torn/contaminated", "Only when you feel like it", "Never if they look clean"], correctIndex: 1, explanation: "Gloves are single-use and must be changed appropriately." },
      { prompt: "An Exposure Control Plan is used to:", options: ["Plan marketing", "Describe prevention and response procedures for exposures", "Replace PPE requirements", "Avoid documentation"], correctIndex: 1, explanation: "It documents controls, training, and exposure response." },
      { prompt: "After an exposure, documentation matters because it:", options: ["Is optional", "Supports evaluation, follow-up, and compliance", "Is only for insurance", "Only matters if patient complains"], correctIndex: 1, explanation: "Documentation supports medical and compliance requirements." },
    ],
  },
  {
    track: "OSHA",
    title: "Hazard Communication (Chemical Safety + SDS) for Dental Practices",
    version: "1.0",
    estMinutes: 16,
    contentMarkdown: `# Hazard Communication (HazCom) in a Dental Office

## Learning objectives
You will learn to:
- Explain what an SDS is and how to use it
- Handle and store chemicals safely
- Follow labeling and secondary-container rules
- Respond appropriately to chemical spills

---

## What is Hazard Communication?
HazCom ensures staff understand chemical hazards present in the workplace.
Dental practices often use strong disinfectants, sterilants, and other chemicals.

---

## SDS (Safety Data Sheet)
An SDS describes:
- Chemical hazards
- Safe handling and storage
- Required PPE
- First aid and spill response

SDS must be accessible to staff during work.

---

## Labels and secondary containers
If you pour a chemical into a new container, it must be labeled per office policy.
Unlabeled chemicals lead to misuse and exposures.

---

## Safe handling tips
- Follow dilution instructions
- Use ventilation when indicated
- Wear PPE recommended by SDS
- Store chemicals away from food and incompatible materials

---

## Spill response
Follow office spill procedure and consult SDS.
Do not improvise (e.g., mixing chemicals or washing unknown substances down a sink).

---

## Key takeaways
- SDS tells you hazards, PPE, and emergency steps.
- Label chemicals correctly.
- Store and use per instructions.
`,
    quiz: [
      { prompt: "An SDS is best described as:", options: ["A patient consent form", "A document describing chemical hazards, safe handling, and emergencies", "A payroll report", "A marketing brochure"], correctIndex: 1, explanation: "SDS documents safety info for chemicals." },
      { prompt: "A HazCom requirement includes:", options: ["Removing chemical labels", "Ensuring chemicals are labeled and SDS are accessible", "Storing chemicals in unmarked containers", "Training only dentists"], correctIndex: 1, explanation: "Labeling and SDS access are core HazCom requirements." },
      { prompt: "If you transfer a disinfectant into a secondary bottle, you should:", options: ["Leave it unlabeled", "Label it appropriately per policy", "Only label it if it smells strong", "Hide it"], correctIndex: 1, explanation: "Secondary containers must be identified to prevent misuse." },
      { prompt: "Proper dilution matters because:", options: ["It improves smell", "Wrong dilution can reduce effectiveness or increase hazard", "It's optional", "Only matters in hospitals"], correctIndex: 1, explanation: "Incorrect concentration can create safety and infection-control issues." },
      { prompt: "SDS documents should be:", options: ["Only at corporate", "Accessible to staff during their shift", "Only with the vendor", "Only for inspectors"], correctIndex: 1, explanation: "Staff need access for safe handling and emergencies." },
      { prompt: "A good chemical storage practice is:", options: ["Store near food", "Store per instructions and away from incompatible materials", "Mix chemicals to save space", "Store open containers on the floor"], correctIndex: 1, explanation: "Proper storage reduces exposure and reaction risks." },
      { prompt: "PPE for chemical use should be based on:", options: ["Fashion", "SDS recommendations and office policy", "Cheapest option", "Patient preference"], correctIndex: 1, explanation: "SDS provides guidance on required PPE." },
      { prompt: "If a chemical spill occurs, the first step is to:", options: ["Ignore it", "Follow spill procedure and consult SDS for emergency measures", "Wash it down the sink", "Ask a patient for help"], correctIndex: 1, explanation: "Spill response should follow procedure and SDS guidance." },
    ],
  },
  {
    track: "OSHA",
    title: "PPE & Infection Control (Practical Application in Dental Operatories)",
    version: "1.0",
    estMinutes: 16,
    contentMarkdown: `# PPE & Infection Control in Dental Operatories

## Learning objectives
You will learn to:
- Use PPE correctly and understand when to replace it
- Avoid cross-contamination behaviors (phones, pens, doorknobs)
- Apply surface disinfection contact-time rules
- Understand safe donning/doffing basics

---

## Why PPE matters
Dental procedures create splash/aerosol risk and involve contaminated surfaces.
PPE is a barrier that reduces exposure.

---

## Common PPE in dentistry
- Gloves
- Masks/respirators as required by office policy
- Eye protection/face shields
- Gowns/lab coats

---

## Key behaviors
### Gloves
- Change between patients
- Change if torn or heavily contaminated
- Never touch personal items (phone) with contaminated gloves

### Masks and eye protection
- Replace masks when wet/soiled or per policy
- Eye protection prevents exposure during procedures and cleaning

### Doffing and contamination
Removing PPE can contaminate hands/clothing if done incorrectly.
Hand hygiene remains essential.

---

## Surface disinfection: the contact-time rule
Many disinfectants require surfaces to remain wet for a specified time to work.
Follow the label instructions.

---

## Key takeaways
- PPE is only protective when used correctly.
- Phones are contamination magnets.
- Disinfectants require proper contact time.
`,
    quiz: [
      { prompt: "Gloves should be changed:", options: ["Once per day", "Between patients and when torn/contaminated", "Only when the doctor says", "Never if they look clean"], correctIndex: 1, explanation: "Gloves are single-use and must be replaced appropriately." },
      { prompt: "A common cross-contamination mistake is:", options: ["Changing gloves between patients", "Touching a phone with contaminated gloves", "Using eye protection during procedures", "Wearing masks when needed"], correctIndex: 1, explanation: "Phones and personal items can become contaminated." },
      { prompt: "Hand hygiene is still required because:", options: ["Gloves never have holes", "Hands can be contaminated during glove removal and gloves can fail", "It's only for inspectors", "It replaces disinfection"], correctIndex: 1, explanation: "Hand hygiene is essential even with glove use." },
      { prompt: "Disinfectants should be used according to:", options: ["Label contact time instructions", "Whatever feels fast", "Only water if surfaces look clean", "Patient preference"], correctIndex: 0, explanation: "Contact time is required for effectiveness." },
      { prompt: "Masks should be replaced:", options: ["Only weekly", "When wet/soiled or per office policy", "Never during the day", "Only after lunch"], correctIndex: 1, explanation: "Wet/soiled masks lose effectiveness." },
      { prompt: "Eye protection is important because it:", options: ["Replaces masks", "Protects against splashes and aerosols", "Improves vision", "Is optional in operatories"], correctIndex: 1, explanation: "Dental work creates splash/aerosol exposure risk." },
      { prompt: "Proper PPE removal matters because:", options: ["It looks professional", "Incorrect removal can contaminate hands/clothing", "It replaces sterilization", "It prevents all infections"], correctIndex: 1, explanation: "Doffing is a high-risk moment for contamination." },
      { prompt: "If a gown is visibly contaminated, you should:", options: ["Wear it all day", "Replace it according to policy", "Shake it off in the hallway", "Ask a patient to clean it"], correctIndex: 1, explanation: "Contaminated PPE should be replaced to prevent spread." },
    ],
  },
  {
    track: "OSHA",
    title: "Ergonomics & Injury Prevention (Dental Work-Related Strain)",
    version: "1.0",
    estMinutes: 14,
    contentMarkdown: `# Ergonomics & Injury Prevention in Dentistry

## Learning objectives
You will learn to:
- Recognize common strain risks in dental work
- Apply posture and positioning improvements
- Use micro-breaks and task rotation to reduce repetitive strain
- Report early symptoms to prevent chronic injury

---

## Why this matters
Dental work involves static posture, fine motor repetition, and awkward neck/wrist positions.
Ergonomic injuries build slowly and can end careers.

---

## Common risks
- Forward head posture and neck strain
- Rounded shoulders and upper back tension
- Wrist/hand strain from repetitive instruments
- Lower back strain from leaning

---

## Better ergonomics (practical actions)
- Adjust patient chair height and head position
- Keep elbows close to body where possible
- Maintain neutral wrist position
- Use magnification/lighting to reduce leaning
- Take short micro-breaks (20-30 seconds)

---

## Reporting early
Report discomfort early so workflow can be adjusted.
Ignoring pain usually makes it worse.

---

## Key takeaways
- Ergonomics is a habit.
- Small changes prevent big injuries.
- Early reporting reduces long-term harm.
`,
    quiz: [
      { prompt: "A key ergonomic goal is to:", options: ["Work faster at any cost", "Maintain neutral posture and reduce awkward positions", "Avoid moving during the day", "Eliminate PPE"], correctIndex: 1, explanation: "Neutral posture reduces strain and injury risk." },
      { prompt: "Micro-breaks are useful because they:", options: ["Waste time", "Reduce fatigue and repetitive strain by allowing recovery", "Replace exercise", "Eliminate need for proper posture"], correctIndex: 1, explanation: "Short breaks reduce cumulative strain." },
      { prompt: "If you feel early symptoms of strain, you should:", options: ["Ignore it", "Report early and adjust ergonomics", "Only tell patients", "Wait until it becomes severe"], correctIndex: 1, explanation: "Early intervention prevents chronic injury." },
      { prompt: "Patient positioning helps ergonomics by:", options: ["Reducing operator bending and awkward angles", "Making the room louder", "Eliminating instrument needs", "Reducing need for gloves"], correctIndex: 0, explanation: "Proper positioning reduces clinician strain." },
      { prompt: "A common ergonomic risk in dentistry is:", options: ["Coal exposure", "Sustained forward head posture during procedures", "Working outdoors in snow", "Operating heavy machinery"], correctIndex: 1, explanation: "Forward head posture is a frequent contributor to neck/back pain." },
      { prompt: "Task rotation helps by:", options: ["Increasing repetitive motion", "Distributing physical stress across different muscles", "Removing need for training", "Increasing chemical exposure"], correctIndex: 1, explanation: "Rotation reduces repetitive load on the same tissues." },
      { prompt: "Neutral wrist posture matters because it:", options: ["Looks better", "Reduces tendon and nerve irritation risk", "Prevents all exposures", "Replaces sterilization"], correctIndex: 1, explanation: "Neutral alignment reduces repetitive stress injuries." },
      { prompt: "The best time to address discomfort is:", options: ["At the end of the year", "As soon as symptoms start", "Only after surgery is needed", "Never"], correctIndex: 1, explanation: "Early action prevents chronic injury." },
    ],
  },
];

export async function seedLibraryModules() {
  console.log("Seeding library modules (idempotent)...");
  let created = 0;
  let updated = 0;

  for (const mod of libraryModules) {
    const existing = await storage.getLibraryModuleByKey(mod.title, mod.version, mod.track);

    let moduleId: string;

    if (existing) {
      await storage.updateModule(existing.id, {
        estMinutes: mod.estMinutes,
        contentMarkdown: mod.contentMarkdown,
        moduleTrack: mod.track,
        status: "PUBLISHED",
      });
      moduleId = existing.id;
      await storage.deleteQuizQuestionsByModule(moduleId);
      updated++;
    } else {
      const created_mod = await storage.createModule({
        track: mod.track as any,
        moduleTrack: mod.track,
        title: mod.title,
        version: mod.version,
        estMinutes: mod.estMinutes,
        contentMarkdown: mod.contentMarkdown,
        source: "LIBRARY",
        status: "PUBLISHED",
        publishedAt: new Date(),
      });
      moduleId = created_mod.id;
      created++;
    }

    for (const q of mod.quiz) {
      await storage.createQuizQuestion({
        moduleTemplateId: moduleId,
        prompt: q.prompt,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
      });
    }
  }

  console.log(`Library modules seeded: ${created} created, ${updated} updated.`);
}

const evidenceGuidanceMap: Record<string, string> = {
  "Create risk mitigation plan": "Upload a document listing each identified risk, its severity level, and the specific steps your office will take to address it. Include responsible parties and target dates. PDF or Word format preferred.",
  "Upload completed risk assessment report": "Upload the full risk assessment report covering all systems that handle ePHI. Should include: systems inventory, threat analysis, vulnerability assessment, risk levels, and current safeguards. Signed and dated by the assessor.",
  "Upload updated NPP document": "Upload your current Notice of Privacy Practices (NPP). Must include: effective date, uses/disclosures of PHI, patient rights, breach notification procedures, and privacy officer contact information. PDF format preferred.",
  "Renew or update expired BAAs": "Upload signed copies of any renewed or updated Business Associate Agreements. Each BAA should identify the vendor, scope of PHI access, security obligations, and breach notification requirements.",
  "Upload BAA tracking spreadsheet": "Upload a spreadsheet or document listing all vendors with PHI access. Include: vendor name, BAA status (current/expired), expiration date, type of PHI accessed, and date last reviewed. CSV, Excel, or PDF format.",
  "Export training completion report": "Upload a training completion report showing all staff members, their assigned HIPAA modules, completion dates, and quiz scores. Tip: You can export these records from the Audit Pack Exports page under Compliance. Wait until all staff show fully compliant on the readiness bar before exporting for a complete report.",
  "Export BBP training completion records": "Upload Bloodborne Pathogen training completion records for all at-risk employees. Should include: employee name, job classification, training date, and trainer name. Tip: You can export these records from the Audit Pack Exports page under Compliance. Wait until all staff show fully compliant on the readiness bar before exporting for a complete report.",
  "Upload updated chemical inventory list": "Upload a complete inventory of all hazardous chemicals in your office. Include: product name, manufacturer, SDS availability status, location stored, and date last reviewed. Spreadsheet or PDF format.",
  "Verify fire extinguisher inspections are current": "Upload fire extinguisher inspection tags or a log showing monthly visual inspections and annual professional inspections. Include: extinguisher location, inspection date, inspector name, and pass/fail status.",
  "Upload updated emergency action plan": "Upload your current Emergency Action Plan document. Should include: evacuation routes, assembly points, emergency contacts, staff role assignments, and date of last drill. PDF format preferred.",
  "Upload updated Exposure Control Plan": "Upload the reviewed Exposure Control Plan (ECP). Must include: exposure determination by job classification, schedule of implementation, hepatitis B vaccination policy, post-exposure procedures, and annual review date. Signed by the reviewer.",
};

async function backfillEvidenceGuidance() {
  const templates = await db.select().from(complianceChecklistItemTemplates)
    .where(and(
      eq(complianceChecklistItemTemplates.requiresEvidence, true),
      isNull(complianceChecklistItemTemplates.evidenceGuidance)
    ));

  let updated = 0;
  for (const t of templates) {
    const guidance = evidenceGuidanceMap[t.label];
    if (guidance) {
      await db.update(complianceChecklistItemTemplates)
        .set({ evidenceGuidance: guidance })
        .where(eq(complianceChecklistItemTemplates.id, t.id));
      updated++;
    }
  }
  if (updated > 0) {
    console.log(`Backfilled evidence guidance for ${updated} checklist item templates.`);
  }
}

async function seedPolicyTemplates() {
  const existing = await storage.getAllPolicyTemplates();
  const existingCategories = new Set(existing.map(t => t.category));

  console.log("Checking policy templates...");

  const templates: { title: string; category: string; description: string; body: string; requirementKey?: string }[] = [
    {
      title: "HIPAA Privacy Policy",
      category: "HIPAA_PRIVACY",
      requirementKey: "HIPAA_PRIVACY",
      description: "Professional privacy policy template for dental practices covering PHI use, disclosure, and patient rights.",
      body: `## HIPAA Privacy Policy

### Purpose
This policy establishes guidelines for the use and protection of Protected Health Information (PHI) at {{practice_name}}, located at {{practice_address}}. All workforce members must comply with this policy effective {{date}}.

### Scope
This policy applies to all employees, contractors, and volunteers of {{practice_name}} who access, use, or disclose PHI in any form.

### Use and Disclosure of PHI
- PHI may be used or disclosed for Treatment, Payment, and Healthcare Operations (TPO) without patient authorization
- All other uses and disclosures require written patient authorization
- De-identified information is not subject to these restrictions
- Verify the identity and authority of persons requesting PHI before disclosure

### Patient Rights
Patients of {{practice_name}} have the right to:
- Access and obtain copies of their health records
- Request amendments to their health information
- Receive an accounting of disclosures made outside of TPO
- Request restrictions on certain uses and disclosures
- Request confidential communications via alternative means

### Minimum Necessary Standard
Workforce members must limit PHI access, use, and disclosure to the minimum amount necessary to accomplish the intended purpose. Role-based access controls are enforced in all electronic systems.

### Business Associates
{{practice_name}} maintains Business Associate Agreements (BAAs) with all vendors and partners who access PHI on behalf of the practice. Contact {{practice_email}} for questions regarding vendor agreements.

### Breach Notification
In the event of a breach of unsecured PHI, {{practice_name}} will notify affected individuals, HHS, and (when applicable) the media in accordance with HIPAA requirements. Report suspected breaches to the Privacy Officer immediately.

### Complaints
Patients or workforce members may file a complaint regarding privacy practices by contacting {{practice_name}} at {{practice_phone}} or {{practice_email}}. No retaliation will be taken against any person who files a complaint.

### Responsible Party
The Privacy Officer of {{practice_name}} is responsible for the development, implementation, and maintenance of this policy. Last reviewed: {{date}}.`,
    },
    {
      title: "HIPAA Security Policy",
      category: "HIPAA_SECURITY",
      requirementKey: "HIPAA_SECURITY",
      description: "Security safeguards for protecting electronic Protected Health Information (ePHI) in dental practices.",
      body: `## HIPAA Security Policy

### Purpose
This policy defines the administrative, physical, and technical safeguards that {{practice_name}} implements to protect electronic Protected Health Information (ePHI). Effective date: {{date}}.

### Administrative Safeguards
- A designated Security Officer oversees all security operations
- Workforce members receive security training within 30 days of hire and annually thereafter
- Access to ePHI is granted based on job role and minimum necessary requirements
- Terminated employees have access revoked within 24 hours

### Physical Safeguards
- Workstations displaying ePHI are positioned away from public view
- Server rooms and network equipment at {{practice_address}} are secured with restricted access
- Portable devices containing ePHI must be encrypted and physically secured when not in use
- Printed PHI is disposed of in designated shred bins

### Technical Safeguards
- Unique user IDs and strong passwords are required for all system access
- Multi-factor authentication is enabled for remote access and administrative accounts
- Automatic session timeout is configured after 10 minutes of inactivity
- All ePHI transmitted over public networks is encrypted using TLS 1.2 or higher

### Risk Assessment
{{practice_name}} conducts a comprehensive risk assessment annually and whenever significant changes occur to systems or operations. Findings are documented and remediation plans are tracked to completion.

### Incident Response
All suspected security incidents must be reported immediately to the Security Officer at {{practice_email}} or {{practice_phone}}. Incidents are investigated, documented, and resolved per the Incident Response Procedure.

### Workforce Training
All workforce members of {{practice_name}} complete security awareness training covering password hygiene, phishing recognition, device security, and proper handling of ePHI.

### Documentation
All security policies, procedures, risk assessments, and incident reports are retained for a minimum of six years. Last reviewed: {{date}}, {{year}}.`,
    },
    {
      title: "Incident Response Procedure",
      category: "INCIDENT_RESPONSE",
      requirementKey: "INCIDENT_RESPONSE",
      description: "Step-by-step procedures for handling data breaches and security incidents in dental practices.",
      body: `## Incident Response Procedure

### Purpose
This procedure provides {{practice_name}} workforce members with clear steps for identifying, reporting, and responding to security incidents and potential breaches of PHI. Contact {{practice_phone}} for immediate assistance.

### Incident Classification
- **Level 1 (Low):** Minor policy violation with no PHI exposure (e.g., unlocked workstation)
- **Level 2 (Medium):** Potential PHI exposure affecting a limited number of individuals (e.g., misdirected fax or email)
- **Level 3 (High):** Confirmed breach affecting multiple individuals or involving sensitive data (e.g., ransomware, stolen device)

### Reporting Procedures
- All workforce members must report suspected incidents to the Privacy/Security Officer immediately
- Reports can be made verbally, by email to {{practice_email}}, or through the internal reporting system
- Do not attempt to investigate or remediate independently

### Investigation Steps
- The Security Officer will assess the scope, affected systems, and individuals impacted
- Preserve all evidence including logs, emails, screenshots, and affected devices
- Interview involved parties and document findings
- Determine whether the incident constitutes a reportable breach

### Notification Requirements
If a breach is confirmed, {{practice_name}} will:
- Notify affected individuals within 60 days of discovery
- Report to HHS via the breach notification portal
- Notify media outlets if 500 or more individuals are affected in a single jurisdiction

### Documentation
All incidents are logged with date, time, description, individuals involved, PHI affected, containment actions, and resolution. Records are retained for six years.

### Recovery Procedures
- Restore affected systems from verified clean backups
- Reset compromised credentials and review access controls
- Implement additional safeguards to prevent recurrence

### Post-Incident Review
Within 30 days of resolution, {{practice_name}} conducts a post-incident review to identify root causes, evaluate response effectiveness, and update policies and training as needed. Reviewed {{date}}.`,
    },
    {
      title: "Workforce Sanctions Policy",
      category: "SANCTIONS",
      requirementKey: "SANCTIONS",
      description: "Disciplinary policy for HIPAA violations and non-compliance by workforce members.",
      body: `## Workforce Sanctions Policy

### Purpose
This policy establishes consistent and fair disciplinary measures for workforce members of {{practice_name}} who violate HIPAA regulations, privacy and security policies, or related procedures. Effective {{date}}.

### Covered Persons
This policy applies to all employees, contractors, volunteers, and any other persons whose conduct is under the direct control of {{practice_name}}, located at {{practice_address}}.

### Types of Violations
- **Unintentional:** Accidental disclosure or access without malicious intent
- **Negligent:** Failure to follow established policies and procedures
- **Intentional:** Deliberate unauthorized access, use, or disclosure of PHI
- **Repeat Offenses:** Multiple violations regardless of category

### Sanctions Schedule
- **Verbal Warning:** First minor or unintentional violation with documented counseling
- **Written Warning:** Second minor violation or first negligent violation
- **Suspension:** Serious or repeated negligent violations; pending investigation of intentional violations
- **Termination:** Intentional violations, pattern of non-compliance, or any violation resulting in significant harm

### Investigation Process
- All reported violations are investigated by the Privacy/Security Officer
- The workforce member is informed of the allegation and given an opportunity to respond
- Findings and recommendations are documented and reviewed with management
- Sanctions are applied consistently regardless of position or tenure

### Documentation
All sanctions are documented including the violation, investigation findings, sanction applied, and any corrective actions required. Records are maintained confidentially for a minimum of six years.

### Appeals
Workforce members may appeal a sanction in writing to the practice administrator within 10 business days. Appeals are reviewed and a final determination is communicated within 15 business days. Contact {{practice_email}} for details.

### Training Requirements
Following any sanction, the workforce member must complete targeted retraining on the relevant policy area before resuming full duties. {{practice_name}} tracks all retraining completion. Reviewed {{year}}.`,
    },
    {
      title: "Acceptable Use Policy",
      category: "AUP",
      requirementKey: "AUP",
      description: "Technology and information systems usage policy for dental practice workforce members.",
      body: `## Acceptable Use Policy

### Purpose
This policy defines acceptable and prohibited uses of information technology resources at {{practice_name}}. All workforce members must read, understand, and comply with this policy. Effective {{date}}.

### Scope
This policy applies to all employees, contractors, and volunteers who access {{practice_name}} computer systems, networks, email, internet, and mobile devices at {{practice_address}} or remotely.

### Authorized Use
- Practice information systems are provided for business purposes related to patient care, operations, and administration
- Limited personal use is permitted provided it does not interfere with work duties or violate any policy

### Prohibited Activities
- Accessing, downloading, or distributing inappropriate, offensive, or illegal content
- Installing unauthorized software or applications on practice devices
- Sharing login credentials or using another person's account
- Circumventing security controls, firewalls, or access restrictions
- Connecting unauthorized devices to the practice network

### Password Requirements
- Passwords must be at least 12 characters with a mix of uppercase, lowercase, numbers, and symbols
- Passwords must be changed every 90 days and may not be reused within 12 cycles
- Never write down or share passwords; use the approved password manager

### Email and Internet Usage
- Do not send PHI via unencrypted email; use the approved secure messaging system
- Be cautious of phishing emails; report suspicious messages to IT immediately
- Do not use personal email accounts for practice business

### Mobile Devices
- Practice-approved mobile devices must have encryption, passcode lock, and remote wipe capability enabled
- Do not store PHI on personal mobile devices unless explicitly authorized
- Report lost or stolen devices to {{practice_phone}} immediately

### Social Media
- Do not post any patient information, photos, or identifiable details on social media
- Do not represent {{practice_name}} on social media without authorization

### Monitoring
{{practice_name}} reserves the right to monitor all activity on practice-owned systems and networks. Users should have no expectation of privacy when using practice resources.

### Violations
Violations of this policy may result in disciplinary action up to and including termination. Report concerns to {{practice_email}}. Reviewed {{year}}.`,
    },
    {
      title: "OSHA Exposure Control Plan",
      category: "OSHA_EXPOSURE_CONTROL",
      requirementKey: "OSHA_EXPOSURE_CONTROL",
      description: "Bloodborne pathogen exposure control plan for dental practices per OSHA standards.",
      body: `## OSHA Exposure Control Plan

### Purpose
This plan establishes procedures to eliminate or minimize employee exposure to bloodborne pathogens at {{practice_name}}, in compliance with OSHA standard 29 CFR 1910.1030. Effective {{date}}.

### Exposure Determination
The following job classifications at {{practice_name}} involve occupational exposure to blood or other potentially infectious materials (OPIM):
- Dentists and dental specialists
- Dental hygienists and dental assistants
- Front desk staff who handle contaminated instruments or materials

### Universal Precautions
All blood and OPIM are treated as if known to be infectious. Universal precautions are observed at all times in clinical areas of {{practice_address}}.

### Engineering Controls
- Sharps containers are placed at each operatory and disposal area
- Self-sheathing needles and safety devices are used where available
- Instrument cassettes are used for transport to minimize handling

### Work Practice Controls
- Hands are washed immediately after glove removal and contact with blood or OPIM
- Eating, drinking, and applying cosmetics are prohibited in clinical areas
- Contaminated needles are never recapped by hand using a two-handed technique

### PPE (Personal Protective Equipment)
{{practice_name}} provides appropriate PPE at no cost, including gloves, masks, protective eyewear, and gowns. PPE is selected based on the anticipated exposure.

### Hepatitis B Vaccination
The Hepatitis B vaccine series is offered to all employees with occupational exposure within 10 days of hire at no cost. Employees may decline in writing.

### Post-Exposure Evaluation
Following an exposure incident, {{practice_name}} provides a confidential medical evaluation, post-exposure prophylaxis as recommended, and follow-up testing. Report incidents immediately to {{practice_phone}}.

### Training
All employees with occupational exposure receive training at hire and annually. Training covers exposure risks, prevention methods, PPE use, and emergency procedures.

### Recordkeeping
Exposure incident reports, training records, and medical records are maintained per OSHA requirements. Medical records are retained for duration of employment plus 30 years. Contact {{practice_email}} for questions. Reviewed {{year}}.`,
    },
    {
      title: "Hazard Communication Program",
      category: "OSHA_HAZCOM",
      requirementKey: "OSHA_HAZCOM",
      description: "Chemical hazard communication program (GHS-aligned) for dental practices.",
      body: `## Hazard Communication Program

### Purpose
This program ensures that all employees of {{practice_name}} are informed about hazardous chemicals in the workplace in compliance with OSHA's Hazard Communication Standard (29 CFR 1910.1200) and the Globally Harmonized System (GHS). Effective {{date}}.

### Scope
This program covers all hazardous chemicals used at {{practice_address}}, including dental materials, disinfectants, sterilization chemicals, laboratory chemicals, and cleaning products.

### Safety Data Sheets (SDS)
- An SDS is maintained for every hazardous chemical on-site
- SDS binders are accessible to all employees in the designated location at all times during work shifts
- SDS are updated when new chemicals are introduced or manufacturers provide revised sheets

### Container Labeling
- All containers of hazardous chemicals are labeled with the product identifier, signal word, hazard statements, pictograms, and manufacturer information
- Secondary containers must be labeled with product name and applicable hazards
- Labels must not be removed or defaced

### Hazardous Chemical Inventory
{{practice_name}} maintains a current inventory of all hazardous chemicals present in the workplace. The inventory is reviewed and updated at least annually and whenever new products are introduced.

### Employee Training
All employees receive hazard communication training at hire and when new hazards are introduced. Training covers:
- Location and availability of the written program and SDS
- How to read and interpret SDS and container labels
- Physical and health hazards of chemicals in the work area
- Protective measures and emergency procedures

### Non-Routine Tasks
Before performing non-routine tasks involving hazardous chemicals, employees receive additional training on the specific hazards and required precautions. Contact {{practice_phone}} for guidance.

### Contractors
Outside contractors working at {{practice_name}} are informed of hazardous chemicals they may encounter. Contractors must provide SDS for any hazardous chemicals they bring on-site. Contact {{practice_email}} for coordination. Reviewed {{year}}.`,
    },
    {
      title: "PPE & Infection Control",
      category: "OSHA_INFECTION_CONTROL",
      requirementKey: "OSHA_INFECTION_CONTROL",
      description: "Personal protective equipment and infection prevention and control procedures for dental practices.",
      body: `## PPE & Infection Control Policy

### Purpose
This policy establishes infection prevention and control procedures and PPE requirements for {{practice_name}} to protect patients and workforce members from infectious disease transmission. Effective {{date}}.

### Standard Precautions
Standard precautions are applied to all patient care activities at {{practice_address}}. All blood, body fluids, non-intact skin, and mucous membranes are treated as potentially infectious.

### Hand Hygiene
- Perform hand hygiene before and after every patient contact
- Use alcohol-based hand rub (60-95% alcohol) or wash with soap and water for at least 20 seconds
- Wash with soap and water when hands are visibly soiled or after contact with blood/OPIM

### PPE Selection and Use
- **Gloves:** Wear during all patient care procedures; change between patients
- **Masks:** Wear surgical masks during procedures that generate splashes or sprays; replace when visibly soiled or damp
- **Protective Eyewear:** Wear during procedures with potential for splashes, sprays, or aerosols
- **Gowns:** Wear when clothing contamination is anticipated
- Remove PPE in proper sequence to avoid self-contamination

### Instrument Processing
- Critical instruments are cleaned, packaged, and sterilized by steam autoclave after each use
- Sterilization is verified with biological indicators (spore tests) at least weekly
- Semi-critical items are sterilized or high-level disinfected per manufacturer instructions

### Surface Disinfection
- Clinical contact surfaces are cleaned and disinfected with EPA-registered hospital-grade disinfectant between patients
- Use surface barriers on difficult-to-clean surfaces and replace between patients
- Housekeeping surfaces are cleaned on a regular schedule using appropriate products

### Waste Management
- Regulated medical waste (sharps, blood-soaked items) is placed in designated containers
- Sharps containers are replaced when three-quarters full
- Waste disposal follows local, state, and federal regulations

### Respiratory Hygiene
- Post respiratory hygiene signage in patient waiting areas
- Provide tissues and no-touch receptacles for patients with respiratory symptoms
- Encourage symptomatic patients to wear a mask in common areas

### Training
All workforce members of {{practice_name}} receive infection control training at hire and annually. Training includes hand hygiene, PPE use, instrument processing, and exposure management. Contact {{practice_email}} or {{practice_phone}} for questions. Reviewed {{year}}.`,
    },
    {
      title: "OSHA Training Policy",
      category: "OSHA_TRAINING",
      requirementKey: "OSHA_TRAINING",
      description: "Annual OSHA training requirements and documentation procedures for dental practice workforce members.",
      body: `## OSHA Training Policy

### Purpose
This policy establishes the requirements for Occupational Safety and Health Administration (OSHA) training at {{practice_name}}. All workforce members must complete required training to ensure a safe work environment. Effective {{date}}.

### Scope
This policy applies to all employees, contractors, and volunteers at {{practice_name}} located at {{practice_address}} who may be exposed to occupational hazards in the dental practice setting.

### Required Training Topics
All workforce members must complete training on the following topics:
- Bloodborne Pathogens (BBP) Standard (29 CFR 1910.1030)
- Hazard Communication (HazCom/GHS) Standard (29 CFR 1910.1200)
- Personal Protective Equipment (PPE) usage and selection
- Infection control and sterilization procedures
- Ergonomics and musculoskeletal disorder prevention
- Fire safety and emergency evacuation procedures

### Training Schedule
- **New Hires**: Must complete all required OSHA training within 10 business days of hire, before performing clinical duties
- **Annual Refresher**: All staff must complete annual refresher training by December 31 of each calendar year
- **Updates**: Additional training is provided within 30 days when new hazards, procedures, or regulations are introduced

### Training Methods
Training may be delivered through:
- In-person instruction by qualified trainers
- Online modules through the {{practice_name}} compliance platform
- Hands-on demonstrations for PPE and equipment
- Combination of methods as appropriate

### Documentation
All training completion records are maintained in the compliance management system. Records include employee name, training date, topic, trainer name, and acknowledgment signature. Records are retained for a minimum of 3 years per OSHA requirements.

### Non-Compliance
Failure to complete required training by the deadline may result in suspension of clinical duties until training is completed. Repeated non-compliance may result in disciplinary action per the Workforce Sanctions Policy.

### Questions
Contact the compliance officer or office manager at {{practice_phone}} or {{practice_email}} with questions about training requirements. Reviewed {{year}}.`,
    },
    {
      title: "Emergency Action Plan",
      category: "EMERGENCY_ACTION_PLAN",
      requirementKey: "EMERGENCY_ACTION_PLAN",
      description: "Emergency preparedness and response procedures including evacuation, severe weather, and medical emergencies for dental practices.",
      body: `## Emergency Action Plan

### Purpose
This plan establishes procedures for {{practice_name}} to protect employees, patients, and visitors during emergency situations. All workforce members must be familiar with these procedures. Effective {{date}}.

### Scope
This plan applies to all personnel and visitors at {{practice_name}} located at {{practice_address}}.

### Emergency Contacts
- Practice Emergency Line: {{practice_phone}}
- Local Emergency Services: 911
- Fire Department: Contact local non-emergency line for your jurisdiction
- Poison Control: 1-800-222-1222

### Fire Emergency
1. Activate the nearest fire alarm pull station
2. Call 911 immediately
3. Use the R.A.C.E. protocol: Rescue, Alarm, Contain, Extinguish/Evacuate
4. Evacuate patients and staff via designated exit routes
5. Assemble at the designated meeting point outside the building
6. Account for all staff and patients using the emergency roster

### Medical Emergency
1. Call 911 for life-threatening emergencies
2. Designate one staff member to meet emergency responders at the entrance
3. Administer basic first aid or CPR as trained
4. Retrieve the emergency medical kit and AED if needed
5. Document the incident using the Incident Report Form

### Severe Weather
1. Monitor weather alerts through the designated notification system
2. Move patients and staff to interior rooms away from windows
3. If tornado warning is issued, shelter in the lowest interior area
4. Do not evacuate during active severe weather warnings

### Power Failure
1. Ensure emergency lighting is operational
2. Safely stop any active dental procedures
3. Secure all patient records and electronic systems
4. Contact the utility provider to report the outage

### Evacuation Procedures
- Primary and secondary evacuation routes are posted at each operatory and hallway
- Staff assigned to assist patients with mobility limitations are designated quarterly
- Evacuation drills are conducted at least twice annually

### Training
All employees receive emergency action plan training at hire and annually. Drills are documented and reviewed for improvement opportunities. Contact {{practice_email}} for questions. Reviewed {{year}}.`,
    },
    {
      title: "Workforce Security & Access Control Policy",
      category: "WORKFORCE_SECURITY",
      requirementKey: "WORKFORCE_SECURITY",
      description: "Access controls, workforce clearance procedures, and termination protocols for safeguarding ePHI in dental practices.",
      body: `## Workforce Security & Access Control Policy

### Purpose
This policy establishes workforce security measures and access controls to protect electronic Protected Health Information (ePHI) at {{practice_name}}, in compliance with HIPAA Security Rule requirements (45 CFR 164.308(a)(3) and 164.312(a)). Effective {{date}}.

### Scope
This policy applies to all workforce members, contractors, and business associates who access information systems containing ePHI at {{practice_name}} located at {{practice_address}}.

### Workforce Clearance
- All workforce members undergo background verification before being granted access to ePHI systems
- Access authorization is based on job role and the minimum necessary standard
- The compliance officer or office manager maintains a current list of authorized users and their access levels

### Access Authorization
Access to ePHI is granted based on the following role categories:
- **Clinical Staff**: Access to patient records, treatment plans, and clinical documentation
- **Administrative Staff**: Access to scheduling, billing, and insurance information
- **Management**: Full system access including reports, audits, and configuration
- **Temporary/Contract Workers**: Limited access specific to their assignment, with defined start and end dates

### Unique User Identification
- Every workforce member is assigned a unique user ID for system access
- Sharing of login credentials is strictly prohibited
- Generic or shared accounts are not permitted for accessing ePHI

### Access Modifications
- Access levels are reviewed when an employee changes roles or responsibilities
- Supervisors must submit access change requests within 5 business days of role changes
- All access modifications are documented in the audit log

### Termination Procedures
Upon workforce member separation (voluntary or involuntary):
1. System access is disabled within 4 hours of separation notification
2. All practice-owned devices, keys, badges, and access cards are collected
3. Remote access credentials are revoked immediately
4. The terminated user's access log is reviewed for any anomalies in the final 30 days

### Physical Access Controls
- Server rooms and network equipment areas are locked and access-restricted
- Visitor access to clinical areas requires sign-in and escort
- Workstation screens auto-lock after 5 minutes of inactivity

### Audit & Review
Access logs are reviewed monthly. A comprehensive access audit is performed annually. Report concerns to {{practice_phone}} or {{practice_email}}. Reviewed {{year}}.`,
    },
    {
      title: "Data Backup & Disaster Recovery Policy",
      category: "DATA_BACKUP_DR",
      requirementKey: "DATA_BACKUP_DR",
      description: "Data backup schedules, disaster recovery procedures, and business continuity planning for dental practice information systems.",
      body: `## Data Backup & Disaster Recovery Policy

### Purpose
This policy establishes data backup procedures and disaster recovery plans for {{practice_name}} to ensure the availability and integrity of electronic Protected Health Information (ePHI) and critical business systems, in compliance with HIPAA Security Rule (45 CFR 164.308(a)(7)). Effective {{date}}.

### Scope
This policy covers all electronic systems, applications, and data at {{practice_name}} located at {{practice_address}}, including patient management systems, billing systems, imaging databases, and compliance records.

### Backup Schedule
- **Daily Incremental Backups**: Performed automatically every night at a scheduled time for all critical systems
- **Weekly Full Backups**: A complete system backup is performed every weekend
- **Monthly Archive**: Monthly backup snapshots are retained for 12 months
- **Annual Archive**: End-of-year backups are retained for a minimum of 7 years per HIPAA requirements

### Backup Storage
- Backups are encrypted using AES-256 encryption before storage
- Primary backup copies are stored in a secure offsite or cloud location
- A secondary backup copy is maintained at a geographically separate facility
- Backup media containing ePHI is handled with the same security controls as live data

### Backup Verification
- Automated backup completion reports are reviewed daily by the designated IT contact
- Backup integrity tests (test restores) are performed monthly on a sample of data
- Full disaster recovery tests are conducted at least annually

### Disaster Recovery Procedures
In the event of a system failure, natural disaster, or data loss:
1. Assess the scope and impact of the incident
2. Notify the practice owner and compliance officer immediately at {{practice_phone}}
3. Activate the disaster recovery plan and notify affected staff
4. Restore critical systems from the most recent verified backup
5. Prioritize systems in this order: patient scheduling, clinical records, billing, email
6. Target recovery time: critical systems within 4 hours, all systems within 24 hours

### Business Continuity
- Paper-based backup procedures are maintained for scheduling and patient intake
- Emergency contact lists for all staff, vendors, and IT support are updated quarterly
- Alternative communication methods are established if email/phone systems are affected

### Roles & Responsibilities
- **Practice Owner/Manager**: Approves disaster recovery plan, authorizes recovery spending
- **IT Contact/Vendor**: Executes backups, performs restores, maintains recovery infrastructure
- **Compliance Officer**: Ensures backup procedures meet HIPAA requirements, reviews audit logs

### Incident Documentation
All backup failures, recovery events, and test results are documented and retained for a minimum of 6 years. Contact {{practice_email}} for questions. Reviewed {{year}}.`,
    },
    {
      title: "Business Associate (BAA) Process Policy",
      category: "BAA_PROCESS",
      requirementKey: "BAA_PROCESS",
      description: "Procedures for identifying vendors who handle PHI and ensuring Business Associate Agreements are executed and maintained.",
      body: `## Business Associate (BAA) Process Policy

### Purpose
This policy establishes procedures for {{practice_name}} to identify, evaluate, and manage business associates who create, receive, maintain, or transmit Protected Health Information (PHI) on behalf of the practice, in compliance with HIPAA (45 CFR 164.502(e) and 164.504(e)). Effective {{date}}.

### Scope
This policy applies to all vendors, contractors, subcontractors, and service providers engaged by {{practice_name}} at {{practice_address}} who may access, handle, store, or process PHI in any form.

### Definition of Business Associate
A Business Associate is any person or entity that performs functions or activities on behalf of {{practice_name}} that involve the use or disclosure of PHI. Common examples include:
- IT service providers and cloud hosting companies
- Billing and coding services
- Dental laboratories
- Shredding and document destruction companies
- Accounting firms with access to patient billing records
- Practice management software vendors
- Claims clearinghouses and electronic health record providers

### BAA Requirement
A signed Business Associate Agreement must be in place before any vendor is granted access to PHI. No PHI may be shared with any vendor without an executed BAA.

### BAA Execution Process
1. **Vendor Identification**: The office manager or compliance officer identifies vendors who may access PHI
2. **Risk Assessment**: Each potential business associate is evaluated for security practices and HIPAA compliance
3. **Agreement Drafting**: The BAA template is customized to reflect the specific services and PHI access involved
4. **Legal Review**: BAAs are reviewed by legal counsel when the arrangement involves significant PHI access
5. **Execution**: Both parties sign the BAA before PHI access begins
6. **Filing**: Executed BAAs are stored in the compliance document management system

### Required BAA Provisions
Each BAA must include:
- Permitted and required uses of PHI
- Agreement not to use or disclose PHI beyond the contract terms
- Appropriate safeguards to prevent unauthorized use or disclosure
- Breach notification obligations and timelines
- Requirements for return or destruction of PHI upon termination
- Subcontractor compliance requirements

### BAA Inventory & Review
- A master inventory of all active BAAs is maintained and reviewed annually
- BAAs are renewed or updated when services change, at least every 2 years
- Expired or terminated BAAs trigger verification that PHI has been returned or destroyed

### Vendor Non-Compliance
If a business associate is found to be non-compliant with the BAA:
1. Document the violation and notify the business associate in writing
2. Establish a corrective action plan with a defined timeline
3. If non-compliance is not corrected, terminate the BAA and report as required
4. Assess whether a breach has occurred and follow the Incident Response Procedure

### Termination
Upon termination of a business associate relationship:
- The vendor must return or destroy all PHI within 30 days
- Confirmation of PHI destruction is obtained in writing
- The BAA inventory is updated to reflect the termination

### Questions
Contact the compliance officer at {{practice_phone}} or {{practice_email}} for questions about BAA requirements. Reviewed {{year}}.`,
    },
  ];

  let seededCount = 0;
  for (const t of templates) {
    if (existingCategories.has(t.category)) {
      continue;
    }
    const template = await storage.createPolicyTemplate({
      title: t.title,
      category: t.category,
      description: t.description,
      requirementKey: t.requirementKey || null,
      status: "ACTIVE",
    });
    await storage.createPolicyTemplateVersion({
      templateId: template.id,
      versionNumber: 1,
      bodyMarkdown: t.body,
    });
    seededCount++;
  }

  if (seededCount > 0) {
    console.log(`Seeded ${seededCount} new policy templates with initial versions.`);
  } else {
    console.log("All policy templates already exist.");
  }
}

export async function seedDatabase() {
  const platformAdmin = await storage.getUserByEmail("platform@protocol4.com");
  if (!platformAdmin) {
    console.log("Seeding platform admin user...");
    const platformHash = await bcrypt.hash("platform123", 10);
    const platformOrg = await storage.createOrganization({
      name: "Protocol4 Platform",
    });
    await db.insert(users).values({
      orgId: platformOrg.id,
      email: "platform@protocol4.com",
      name: "Platform Admin",
      role: "OWNER",
      platformRole: "PLATFORM_ADMIN",
      isActive: true,
      passwordHash: platformHash,
    });
    console.log("Platform admin seeded: platform@protocol4.com / platform123");
  }

  await backfillEvidenceGuidance();

  const existing = await storage.getUserByEmail("demo@protocol4.com");
  if (existing) {
    console.log("Seed data already exists, skipping demo org...");
    await seedLibraryModules();
    await seedComplianceTaskTemplates(existing.orgId, existing.id);
    await seedPolicyTemplates();
    await seedCompliantOrg();
    return;
  }

  console.log("Seeding database...");

  const passwordHash = await bcrypt.hash("demo123", 10);

  const org = await storage.createOrganization({
    name: "Bright Smile Dental",
    address: "123 Main Street, Suite 200, Austin, TX 78701",
    calendarYearStartMonth: 1,
  });

  const owner = await storage.createUser({
    orgId: org.id,
    email: "demo@protocol4.com",
    name: "Dr. Sarah Chen",
    role: "OWNER",
    jobFunction: "Dentist",
    hireDate: new Date("2020-03-15"),
    isActive: true,
    passwordHash,
  });

  const admin = await storage.createUser({
    orgId: org.id,
    email: "admin@protocol4.com",
    name: "Maria Rodriguez",
    role: "OFFICE_ADMIN",
    jobFunction: "Office Manager",
    hireDate: new Date("2021-01-10"),
    isActive: true,
    passwordHash,
  });

  const compOfficer = await storage.createUser({
    orgId: org.id,
    email: "compliance@protocol4.com",
    name: "James Wilson",
    role: "COMPLIANCE_OFFICER",
    jobFunction: "Hygienist",
    hireDate: new Date("2021-06-01"),
    isActive: true,
    passwordHash,
  });

  const staff1 = await storage.createUser({
    orgId: org.id,
    email: "lisa@protocol4.com",
    name: "Lisa Park",
    role: "STAFF",
    jobFunction: "Hygienist",
    hireDate: new Date("2022-02-14"),
    isActive: true,
    passwordHash,
  });

  const staff2 = await storage.createUser({
    orgId: org.id,
    email: "tom@protocol4.com",
    name: "Tom Bradley",
    role: "STAFF",
    jobFunction: "Assistant",
    hireDate: new Date("2023-08-01"),
    isActive: true,
    passwordHash,
  });

  const staff3 = await storage.createUser({
    orgId: org.id,
    email: "nina@protocol4.com",
    name: "Nina Patel",
    role: "STAFF",
    jobFunction: "Front Desk",
    hireDate: new Date("2023-11-15"),
    isActive: true,
    passwordHash,
  });

  await storage.updateOrganization(org.id, { complianceOfficerUserId: compOfficer.id });

  await seedLibraryModules();

  const customModule = await storage.createModule({
    track: "HIPAA" as const,
    moduleTrack: "CUSTOM",
    source: "CUSTOM",
    status: "DRAFT",
    orgId: org.id,
    createdByUserId: owner.id,
    title: "Office Emergency Procedures",
    version: "1.0",
    estMinutes: 20,
    contentMarkdown: `<h2>Office Emergency Procedures</h2>
<p>This custom training module covers emergency procedures specific to our dental practice.</p>
<h3>Fire Safety</h3>
<ul>
<li>Know the location of all fire exits</li>
<li>Know how to use fire extinguishers</li>
<li>Follow the evacuation route posted in each operatory</li>
</ul>
<h3>Medical Emergencies</h3>
<ul>
<li>Know the location of the AED and emergency kit</li>
<li>Call 911 immediately for life-threatening emergencies</li>
<li>Document all incidents in the office incident log</li>
</ul>
<h3>Severe Weather</h3>
<ul>
<li>Move patients to interior rooms away from windows</li>
<li>Monitor weather alerts via the office notification system</li>
<li>Follow the shelter-in-place procedure for tornado warnings</li>
</ul>`,
  });

  const customQuizQuestions = [
    { prompt: "Where should you move patients during a tornado warning?", options: ["Outside the building", "Near windows for visibility", "Interior rooms away from windows", "The parking lot"], correctIndex: 2, explanation: "Patients should be moved to interior rooms away from windows." },
    { prompt: "What is the first step in a life-threatening medical emergency?", options: ["Document in the incident log", "Call 911", "Notify the office manager", "Administer medication"], correctIndex: 1, explanation: "Call 911 immediately for life-threatening emergencies." },
    { prompt: "What should you know about fire extinguishers?", options: ["They are decorative only", "How to use them", "They refill automatically", "Only managers can use them"], correctIndex: 1, explanation: "All staff should know how to use fire extinguishers." },
    { prompt: "Where is the evacuation route posted?", options: ["On the website only", "In each operatory", "Only at the front desk", "In the break room only"], correctIndex: 1, explanation: "Evacuation routes are posted in each operatory." },
    { prompt: "What must be documented after an incident?", options: ["Nothing is required", "Only serious injuries", "All incidents in the office incident log", "Only workers' compensation claims"], correctIndex: 2, explanation: "All incidents must be documented in the office incident log." },
  ];

  for (const q of customQuizQuestions) {
    await storage.createQuizQuestion({
      moduleTemplateId: customModule.id,
      prompt: q.prompt,
      options: q.options,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    });
  }

  const allLibraryModules = await storage.getAllModules();
  const hipaaFundamentals = allLibraryModules.find(m => m.source === "LIBRARY" && m.title.includes("HIPAA Fundamentals"));
  const bbpModule = allLibraryModules.find(m => m.source === "LIBRARY" && m.title.includes("Bloodborne Pathogens"));
  const securityRule = allLibraryModules.find(m => m.source === "LIBRARY" && m.title.includes("Security Rule"));
  const ppeModule = allLibraryModules.find(m => m.source === "LIBRARY" && m.title.includes("PPE & Infection"));

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const fourteenDaysAgo = new Date();
  fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
  const sevenDaysFromNow = new Date();
  sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7);
  const thirtyDaysFromNow = new Date();
  thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
  const fiveDaysFromNow = new Date();
  fiveDaysFromNow.setDate(fiveDaysFromNow.getDate() + 5);

  if (hipaaFundamentals && bbpModule && securityRule && ppeModule) {
    const a1 = await storage.createAssignment({ orgId: org.id, userId: owner.id, moduleTemplateId: hipaaFundamentals.id, dueDate: thirtyDaysAgo, status: "COMPLETED" });
    const a2 = await storage.createAssignment({ orgId: org.id, userId: owner.id, moduleTemplateId: bbpModule.id, dueDate: fourteenDaysAgo, status: "COMPLETED" });
    const a3 = await storage.createAssignment({ orgId: org.id, userId: admin.id, moduleTemplateId: hipaaFundamentals.id, dueDate: thirtyDaysAgo, status: "COMPLETED" });
    const a4 = await storage.createAssignment({ orgId: org.id, userId: staff1.id, moduleTemplateId: hipaaFundamentals.id, dueDate: sevenDaysFromNow, status: "IN_PROGRESS" });
    const a5 = await storage.createAssignment({ orgId: org.id, userId: staff1.id, moduleTemplateId: bbpModule.id, dueDate: fiveDaysFromNow, status: "NOT_STARTED" });
    const a6 = await storage.createAssignment({ orgId: org.id, userId: staff2.id, moduleTemplateId: hipaaFundamentals.id, dueDate: fourteenDaysAgo, status: "OVERDUE" });
    const a7 = await storage.createAssignment({ orgId: org.id, userId: staff2.id, moduleTemplateId: securityRule.id, dueDate: sevenDaysFromNow, status: "NOT_STARTED" });
    const a8 = await storage.createAssignment({ orgId: org.id, userId: staff3.id, moduleTemplateId: ppeModule.id, dueDate: thirtyDaysFromNow, status: "NOT_STARTED" });
    const a9 = await storage.createAssignment({ orgId: org.id, userId: compOfficer.id, moduleTemplateId: securityRule.id, dueDate: fourteenDaysAgo, status: "COMPLETED" });

    await storage.createQuizAttempt({ assignmentId: a1.id, userId: owner.id, completedAt: new Date(thirtyDaysAgo.getTime() - 86400000), score: 100, passed: true, answers: [] });
    await storage.createQuizAttempt({ assignmentId: a2.id, userId: owner.id, completedAt: new Date(fourteenDaysAgo.getTime() - 86400000), score: 80, passed: true, answers: [] });
    await storage.createQuizAttempt({ assignmentId: a3.id, userId: admin.id, completedAt: new Date(thirtyDaysAgo.getTime() - 86400000), score: 90, passed: true, answers: [] });
    await storage.createQuizAttempt({ assignmentId: a9.id, userId: compOfficer.id, completedAt: new Date(fourteenDaysAgo.getTime() - 86400000), score: 95, passed: true, answers: [] });

    const certNum = () => `P4-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
    await storage.createCertificate({ orgId: org.id, userId: owner.id, moduleTemplateId: hipaaFundamentals.id, assignmentId: a1.id, certificateNumber: certNum() });
    await storage.createCertificate({ orgId: org.id, userId: owner.id, moduleTemplateId: bbpModule.id, assignmentId: a2.id, certificateNumber: certNum() });
    await storage.createCertificate({ orgId: org.id, userId: admin.id, moduleTemplateId: hipaaFundamentals.id, assignmentId: a3.id, certificateNumber: certNum() });
    await storage.createCertificate({ orgId: org.id, userId: compOfficer.id, moduleTemplateId: securityRule.id, assignmentId: a9.id, certificateNumber: certNum() });
  }

  await storage.createAuditEvent({ orgId: org.id, actorUserId: owner.id, type: "USER_LOGIN", metadata: { email: owner.email } });
  await storage.createAuditEvent({ orgId: org.id, actorUserId: owner.id, type: "STAFF_INVITED", metadata: { name: staff1.name, email: staff1.email } });
  await storage.createAuditEvent({ orgId: org.id, actorUserId: owner.id, type: "ASSIGNMENT_CREATED", metadata: { module: "HIPAA Fundamentals", assignedTo: staff1.name } });
  await storage.createAuditEvent({ orgId: org.id, actorUserId: owner.id, type: "CERTIFICATE_GENERATED", metadata: { module: "HIPAA Fundamentals", user: owner.name } });
  await storage.createAuditEvent({ orgId: org.id, actorUserId: admin.id, type: "USER_LOGIN", metadata: { email: admin.email } });
  await storage.createAuditEvent({ orgId: org.id, actorUserId: admin.id, type: "CERTIFICATE_GENERATED", metadata: { module: "HIPAA Fundamentals", user: admin.name } });

  await seedComplianceTaskTemplates(org.id, owner.id);
  await seedPolicyTemplates();

  console.log("Seed data created successfully!");

  await seedCompliantOrg();
}

interface TaskTemplateSeed {
  title: string;
  description: string;
  track: string;
  riskWeight: number;
  sortOrder: number;
  checklist: { label: string; requiresEvidence: boolean; evidenceGuidance?: string }[];
}

const complianceTaskSeeds: TaskTemplateSeed[] = [
  {
    title: "Annual HIPAA Risk Assessment",
    description: "Conduct and document the required annual HIPAA risk assessment covering all systems that create, receive, maintain, or transmit ePHI.",
    track: "HIPAA",
    riskWeight: 20,
    sortOrder: 1,
    checklist: [
      { label: "Identify all systems that store or transmit ePHI", requiresEvidence: false },
      { label: "Document current security measures for each system", requiresEvidence: false },
      { label: "Assess threats and vulnerabilities", requiresEvidence: false },
      { label: "Determine risk levels for identified threats", requiresEvidence: false },
      { label: "Create risk mitigation plan", requiresEvidence: true, evidenceGuidance: "Upload a document listing each identified risk, its severity level, and the specific steps your office will take to address it. Include responsible parties and target dates. PDF or Word format preferred." },
      { label: "Upload completed risk assessment report", requiresEvidence: true, evidenceGuidance: "Upload the full risk assessment report covering all systems that handle ePHI. Should include: systems inventory, threat analysis, vulnerability assessment, risk levels, and current safeguards. Signed and dated by the assessor." },
    ],
  },
  {
    title: "HIPAA Privacy Policy Review",
    description: "Review and update the Notice of Privacy Practices and all privacy-related policies. Ensure they reflect current regulations and office procedures.",
    track: "HIPAA",
    riskWeight: 15,
    sortOrder: 2,
    checklist: [
      { label: "Review Notice of Privacy Practices (NPP)", requiresEvidence: false },
      { label: "Update NPP if regulations changed", requiresEvidence: false },
      { label: "Verify NPP is posted in the office", requiresEvidence: false },
      { label: "Confirm patient acknowledgment process is working", requiresEvidence: false },
      { label: "Upload updated NPP document", requiresEvidence: true, evidenceGuidance: "Upload your current Notice of Privacy Practices (NPP). Must include: effective date, uses/disclosures of PHI, patient rights, breach notification procedures, and privacy officer contact information. PDF format preferred." },
    ],
  },
  {
    title: "Business Associate Agreement Audit",
    description: "Review all vendor relationships involving PHI. Ensure current Business Associate Agreements (BAAs) are in place for every vendor that handles PHI.",
    track: "HIPAA",
    riskWeight: 15,
    sortOrder: 3,
    checklist: [
      { label: "List all vendors with access to PHI", requiresEvidence: false },
      { label: "Verify BAA exists for each vendor", requiresEvidence: false },
      { label: "Review BAA terms for compliance", requiresEvidence: false },
      { label: "Renew or update expired BAAs", requiresEvidence: true, evidenceGuidance: "Upload signed copies of any renewed or updated Business Associate Agreements. Each BAA should identify the vendor, scope of PHI access, security obligations, and breach notification requirements." },
      { label: "Upload BAA tracking spreadsheet", requiresEvidence: true, evidenceGuidance: "Upload a spreadsheet or document listing all vendors with PHI access. Include: vendor name, BAA status (current/expired), expiration date, type of PHI accessed, and date last reviewed. CSV, Excel, or PDF format." },
    ],
  },
  {
    title: "HIPAA Training Compliance Verification",
    description: "Verify all staff have completed required annual HIPAA training. Document completion and maintain records for audit purposes.",
    track: "HIPAA",
    riskWeight: 10,
    sortOrder: 4,
    checklist: [
      { label: "Confirm all active staff have current-year HIPAA training assignments", requiresEvidence: false },
      { label: "Follow up with staff who have incomplete training", requiresEvidence: false },
      { label: "Export training completion report", requiresEvidence: true, evidenceGuidance: "Upload a training completion report showing all staff members, their assigned HIPAA modules, completion dates, and quiz scores. Tip: You can export these records from the Audit Pack Exports page under Compliance. Wait until all staff show fully compliant on the readiness bar before exporting for a complete report." },
      { label: "Document any staff exemptions or extensions", requiresEvidence: false },
    ],
  },
  {
    title: "OSHA Written Exposure Control Plan Review",
    description: "Review and update the OSHA Exposure Control Plan (ECP). Ensure it reflects current procedures, job classifications, and exposure determinations.",
    track: "OSHA",
    riskWeight: 20,
    sortOrder: 5,
    checklist: [
      { label: "Review current Exposure Control Plan", requiresEvidence: false },
      { label: "Update job classifications and exposure determinations", requiresEvidence: false },
      { label: "Verify engineering controls and work practice controls", requiresEvidence: false },
      { label: "Update post-exposure evaluation procedures", requiresEvidence: false },
      { label: "Upload updated Exposure Control Plan", requiresEvidence: true, evidenceGuidance: "Upload the reviewed Exposure Control Plan (ECP). Must include: exposure determination by job classification, schedule of implementation, hepatitis B vaccination policy, post-exposure procedures, and annual review date. Signed by the reviewer." },
    ],
  },
  {
    title: "OSHA Bloodborne Pathogen Training Verification",
    description: "Verify all at-risk employees have completed annual Bloodborne Pathogen training as required by OSHA 29 CFR 1910.1030.",
    track: "OSHA",
    riskWeight: 15,
    sortOrder: 6,
    checklist: [
      { label: "Identify all employees with occupational exposure", requiresEvidence: false },
      { label: "Confirm BBP training completed for all at-risk staff", requiresEvidence: false },
      { label: "Export BBP training completion records", requiresEvidence: true, evidenceGuidance: "Upload Bloodborne Pathogen training completion records for all at-risk employees. Should include: employee name, job classification, training date, and trainer name. Tip: You can export these records from the Audit Pack Exports page under Compliance. Wait until all staff show fully compliant on the readiness bar before exporting for a complete report." },
      { label: "Document any training deficiencies and remediation plan", requiresEvidence: false },
    ],
  },
  {
    title: "OSHA Hazard Communication Program Review",
    description: "Review the Hazard Communication (HazCom) program. Verify Safety Data Sheets (SDS) are current and accessible for all hazardous chemicals used.",
    track: "OSHA",
    riskWeight: 10,
    sortOrder: 7,
    checklist: [
      { label: "Inventory all hazardous chemicals in the office", requiresEvidence: false },
      { label: "Verify Safety Data Sheets are current and accessible", requiresEvidence: false },
      { label: "Confirm chemical labeling is correct", requiresEvidence: false },
      { label: "Review HazCom training records", requiresEvidence: false },
      { label: "Upload updated chemical inventory list", requiresEvidence: true, evidenceGuidance: "Upload a complete inventory of all hazardous chemicals in your office. Include: product name, manufacturer, SDS availability status, location stored, and date last reviewed. Spreadsheet or PDF format." },
    ],
  },
  {
    title: "Emergency Action Plan Review",
    description: "Review and update the office emergency action plan. Verify evacuation routes, emergency contacts, and staff assignments are current.",
    track: "OSHA",
    riskWeight: 10,
    sortOrder: 8,
    checklist: [
      { label: "Review evacuation routes and maps", requiresEvidence: false },
      { label: "Update emergency contact information", requiresEvidence: false },
      { label: "Verify fire extinguisher inspections are current", requiresEvidence: true, evidenceGuidance: "Upload fire extinguisher inspection tags or a log showing monthly visual inspections and annual professional inspections. Include: extinguisher location, inspection date, inspector name, and pass/fail status." },
      { label: "Conduct or schedule emergency drill", requiresEvidence: false },
      { label: "Upload updated emergency action plan", requiresEvidence: true, evidenceGuidance: "Upload your current Emergency Action Plan document. Should include: evacuation routes, assembly points, emergency contacts, staff role assignments, and date of last drill. PDF format preferred." },
    ],
  },
];

async function seedComplianceTaskTemplates(orgId: string, ownerId: string) {
  const existing = await storage.getAllComplianceTaskTemplates();
  if (existing.length > 0) {
    await ensureYearlyTaskInstances(orgId);
    return;
  }

  for (const seed of complianceTaskSeeds) {
    const template = await storage.createComplianceTaskTemplate({
      title: seed.title,
      description: seed.description,
      track: seed.track,
      frequency: "ANNUAL",
      riskWeight: seed.riskWeight,
      sortOrder: seed.sortOrder,
    });

    for (let i = 0; i < seed.checklist.length; i++) {
      await storage.createChecklistItemTemplate({
        taskTemplateId: template.id,
        label: seed.checklist[i].label,
        requiresEvidence: seed.checklist[i].requiresEvidence,
        evidenceGuidance: seed.checklist[i].evidenceGuidance || null,
        sortOrder: i,
      });
    }
  }

  await ensureYearlyTaskInstances(orgId);
}

export async function ensureYearlyTaskInstances(orgId: string) {
  const year = new Date().getFullYear();
  const existing = await storage.getComplianceTaskInstancesByOrg(orgId, year);
  if (existing.length > 0) return;

  const templates = await storage.getAllComplianceTaskTemplates();
  const endOfYear = new Date(year, 11, 31);

  for (const template of templates) {
    const instance = await storage.createComplianceTaskInstance({
      orgId,
      templateId: template.id,
      year,
      status: "NOT_STARTED",
      dueDate: endOfYear,
    });

    const checklistTemplates = await storage.getChecklistItemTemplatesByTask(template.id);
    for (const clt of checklistTemplates) {
      await storage.createChecklistItem({
        taskInstanceId: instance.id,
        templateItemId: clt.id,
        label: clt.label,
        requiresEvidence: clt.requiresEvidence,
        sortOrder: clt.sortOrder,
      });
    }
  }
}

async function seedCompliantOrgEvidence(user: { id: string; orgId: string }) {
  const existingEvidence = await storage.getEvidenceByOrg(user.orgId);
  if (existingEvidence.length > 0) {
    return;
  }

  console.log("Seeding compliance evidence files for compliant org...");

  const orgId = user.orgId;
  const currentYear = new Date().getFullYear();
  const taskInstances = await storage.getComplianceTaskInstancesByOrg(orgId, currentYear);
  const templates = await storage.getAllComplianceTaskTemplates();

  const uploadsDir = path.join(process.cwd(), "uploads");
  if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

  const evidenceFiles: { taskTitle: string; fileName: string; content: string }[] = [
    {
      taskTitle: "Annual HIPAA Risk Assessment",
      fileName: "HIPAA_Risk_Assessment_Report.txt",
      content: `HIPAA Risk Assessment Report - ${currentYear}
Perfect Smile Dental | 456 Oak Avenue, Suite 100, Dallas, TX 75201

Assessment Date: January 15, ${currentYear}
Conducted By: Dr. James Rivera, Maria Santos (Compliance Officer)

EXECUTIVE SUMMARY
This annual risk assessment evaluates all systems that create, receive, maintain, or transmit electronic Protected Health Information (ePHI).

SYSTEMS REVIEWED
1. Practice Management Software (Dentrix) - Risk: LOW
2. Digital Imaging System (Dexis) - Risk: LOW
3. Patient Portal (Patient Engage) - Risk: LOW
4. Email Communications (Microsoft 365, encrypted) - Risk: LOW
5. EHR Backup (encrypted cloud) - Risk: LOW

IDENTIFIED RISKS & MITIGATION
- All workstations have automatic screen lock (2 min timeout) - MITIGATED
- Firewall and antivirus updated quarterly - MITIGATED
- Staff access reviewed semi-annually - MITIGATED
- Physical access controlled via keycard - MITIGATED

CONCLUSION: Overall risk level is LOW. All identified risks have been mitigated with appropriate safeguards.

Signed: Dr. James Rivera, Owner
Date: January 15, ${currentYear}`,
    },
    {
      taskTitle: "HIPAA Privacy Policy Review",
      fileName: "Notice_of_Privacy_Practices.txt",
      content: `Notice of Privacy Practices (NPP) - Updated ${currentYear}
Perfect Smile Dental

THIS NOTICE DESCRIBES HOW MEDICAL INFORMATION ABOUT YOU MAY BE USED AND
DISCLOSED AND HOW YOU CAN GET ACCESS TO THIS INFORMATION. PLEASE REVIEW IT CAREFULLY.

Effective Date: January 1, ${currentYear}
Last Reviewed: January 20, ${currentYear}

USES AND DISCLOSURES OF PHI
- Treatment: We may use your PHI to provide dental care.
- Payment: We may use your PHI to bill and collect payment.
- Healthcare Operations: We may use your PHI for quality improvement.

YOUR RIGHTS
- Right to access your records
- Right to request amendments
- Right to an accounting of disclosures
- Right to request restrictions
- Right to confidential communications

BREACH NOTIFICATION
We will notify you within 60 days of discovery of any breach of your unsecured PHI.

Contact: Maria Santos, Privacy Officer
Phone: (214) 555-0100

Status: REVIEWED AND CURRENT - No regulatory changes required this cycle.`,
    },
    {
      taskTitle: "Business Associate Agreement Audit",
      fileName: "BAA_Tracking_Sheet.txt",
      content: `Business Associate Agreement (BAA) Tracking Sheet - ${currentYear}
Perfect Smile Dental

Last Reviewed: February 1, ${currentYear}
Reviewed By: Maria Santos, Compliance Officer

VENDOR                        | BAA STATUS  | EXPIRY       | PHI ACCESS
------------------------------|-------------|--------------|------------
Dentrix (Henry Schein)        | CURRENT     | Dec 31, ${currentYear + 1} | Full EHR
Dexis Imaging                 | CURRENT     | Jun 30, ${currentYear + 1} | Imaging
Delta Dental Insurance        | CURRENT     | Dec 31, ${currentYear}     | Claims
Microsoft 365 (BAA)           | CURRENT     | Ongoing      | Email
Iron Mountain                 | CURRENT     | Mar 31, ${currentYear + 1} | Offsite backup
Stericycle                    | CURRENT     | Dec 31, ${currentYear}     | Waste disposal
Patient Engage Portal         | CURRENT     | Dec 31, ${currentYear + 1} | Portal

TOTAL VENDORS: 7
BAAs CURRENT: 7/7 (100%)
ACTION ITEMS: None - all agreements are current.`,
    },
    {
      taskTitle: "HIPAA Training Compliance Verification",
      fileName: "HIPAA_Training_Completion_Report.txt",
      content: `HIPAA Training Compliance Verification Report - ${currentYear}
Perfect Smile Dental

Report Date: February 5, ${currentYear}
Generated By: Protocol4 Compliance Platform

STAFF TRAINING STATUS
NAME                 | ROLE           | MODULES COMPLETED | STATUS
---------------------|----------------|-------------------|----------
Dr. James Rivera     | Dentist/Owner  | 5/5 HIPAA         | COMPLIANT
Maria Santos         | Office Manager | 5/5 HIPAA         | COMPLIANT
Rachel Kim           | Hygienist      | 5/5 HIPAA         | COMPLIANT
David Thompson       | Assistant      | 5/5 HIPAA         | COMPLIANT
Emily Carter         | Front Desk     | 5/5 HIPAA         | COMPLIANT

SUMMARY
- Total Active Staff: 5
- HIPAA Training Complete: 5/5 (100%)
- Average Quiz Score: 93%
- Deficiencies: None
- Extensions Granted: None

All staff have completed required HIPAA training for ${currentYear}.`,
    },
    {
      taskTitle: "OSHA Written Exposure Control Plan Review",
      fileName: "Exposure_Control_Plan.txt",
      content: `OSHA Exposure Control Plan (ECP) - ${currentYear} Annual Review
Perfect Smile Dental

Reviewed: January 25, ${currentYear}
Reviewed By: Dr. James Rivera, Maria Santos

1. EXPOSURE DETERMINATION
Job Classifications with Occupational Exposure:
- Dentist: Direct patient contact, procedures
- Hygienist: Direct patient contact, scaling, polishing
- Dental Assistant: Chair-side assistance, instrument handling
- Front Desk: Limited (emergency first aid only)

2. ENGINEERING CONTROLS
- Self-sheathing needles in use: YES
- Sharps containers at each operatory: YES
- Rubber dam isolation available: YES
- High-volume evacuation: YES

3. WORK PRACTICE CONTROLS
- Hand hygiene protocol: Posted and enforced
- PPE requirements: Documented per position
- Instrument reprocessing: CDC guidelines followed

4. POST-EXPOSURE PROCEDURES
- Exposure incident report form: Current
- Medical evaluation provider: Dallas Occupational Health
- Follow-up protocol: Documented

STATUS: Plan reviewed and updated. No changes required from previous year.`,
    },
    {
      taskTitle: "OSHA Bloodborne Pathogen Training Verification",
      fileName: "BBP_Training_Records.txt",
      content: `Bloodborne Pathogen Training Verification - ${currentYear}
Perfect Smile Dental

Report Date: February 5, ${currentYear}

EMPLOYEES WITH OCCUPATIONAL EXPOSURE
NAME                 | JOB FUNCTION   | BBP TRAINING  | DATE COMPLETED
---------------------|----------------|---------------|----------------
Dr. James Rivera     | Dentist        | COMPLETE      | Jan 10, ${currentYear}
Rachel Kim           | Hygienist      | COMPLETE      | Jan 12, ${currentYear}
David Thompson       | Assistant      | COMPLETE      | Jan 11, ${currentYear}
Maria Santos         | Office Manager | COMPLETE      | Jan 14, ${currentYear}
Emily Carter         | Front Desk     | COMPLETE      | Jan 15, ${currentYear}

TRAINING TOPICS COVERED
- Bloodborne pathogen identification and transmission
- OSHA Bloodborne Pathogens Standard (29 CFR 1910.1030)
- Exposure Control Plan review
- PPE selection and use
- Sharps safety and disposal
- Post-exposure procedures
- Hepatitis B vaccination status

ALL AT-RISK EMPLOYEES TRAINED: YES (5/5)
DEFICIENCIES: None`,
    },
    {
      taskTitle: "OSHA Hazard Communication Program Review",
      fileName: "Chemical_Inventory.txt",
      content: `Hazardous Chemical Inventory - ${currentYear}
Perfect Smile Dental

Last Updated: January 28, ${currentYear}
Reviewed By: Maria Santos

CHEMICAL                      | LOCATION      | SDS CURRENT | HAZARD CLASS
------------------------------|---------------|-------------|---------------
Sodium Hypochlorite (bleach)  | Sterilization | YES         | Corrosive
Glutaraldehyde (Cidex)        | Sterilization | YES         | Toxic/Irritant
Isopropyl Alcohol 70%         | Operatories   | YES         | Flammable
Hydrogen Peroxide 3%          | Operatories   | YES         | Oxidizer
Composite Resin Materials     | Lab           | YES         | Irritant
Phosphoric Acid Etch          | Operatories   | YES         | Corrosive
Dental Impression Materials   | Operatories   | YES         | Irritant
Surface Disinfectant (CaviCide)| All areas    | YES         | Irritant

TOTAL CHEMICALS: 8
SDS SHEETS CURRENT: 8/8 (100%)
SDS BINDER LOCATION: Front desk and sterilization area
LABELING COMPLIANT: YES

HazCom Training: All staff trained during annual OSHA training.
Program Status: COMPLIANT`,
    },
    {
      taskTitle: "OSHA Infection Control Audit",
      fileName: "Infection_Control_Audit.txt",
      content: `Infection Control Audit Report - ${currentYear}
Perfect Smile Dental

Audit Date: February 3, ${currentYear}
Auditor: Maria Santos, Compliance Officer

STERILIZATION MONITORING
- Biological indicator (spore test) frequency: Weekly
- Last failed spore test: None in past 24 months
- Sterilizer maintenance: Current (serviced Jan ${currentYear})
- Chemical indicators used on every pack: YES

HAND HYGIENE COMPLIANCE
- Observation period: January 15-31, ${currentYear}
- Compliance rate: 98%
- Corrective actions: Brief refresher provided to 1 staff member

PPE COMPLIANCE
- Gloves: 100% compliance
- Masks: 100% compliance
- Eye protection: 100% compliance
- Lab coats: 100% compliance

INSTRUMENT PROCESSING
- Ultrasonic cleaning: YES
- Packaging before sterilization: YES
- Sterile storage protocol: Compliant
- Single-use items: Properly disposed

ENVIRONMENTAL SURFACES
- Operatory turnover protocol: Compliant
- Clinical contact surfaces: Barrier-protected or disinfected
- Housekeeping surfaces: Cleaned daily

OVERALL STATUS: COMPLIANT - No deficiencies noted.`,
    },
  ];

  for (const evFile of evidenceFiles) {
    const matchedTemplate = templates.find(t => t.title === evFile.taskTitle);
    if (!matchedTemplate) continue;

    const matchedInstance = taskInstances.find(inst => inst.templateId === matchedTemplate.id);
    if (!matchedInstance) continue;

    const diskFileName = `evidence_${Date.now()}_${Math.random().toString(36).substr(2, 8)}_${evFile.fileName}`;
    fs.writeFileSync(path.join(uploadsDir, diskFileName), evFile.content, "utf-8");

    await storage.createEvidence({
      taskInstanceId: matchedInstance.id,
      checklistItemId: null as any,
      orgId,
      fileName: evFile.fileName,
      filePath: diskFileName,
      fileSize: Buffer.byteLength(evFile.content, "utf-8"),
      mimeType: "text/plain",
      uploadedByUserId: user.id,
    });
  }

  await storage.createAuditEvent({ orgId, actorUserId: user.id, type: "EVIDENCE_UPLOADED", metadata: { count: evidenceFiles.length, description: "Annual compliance evidence uploaded" } });
  console.log(`Seeded ${evidenceFiles.length} evidence files for compliant org.`);
}

async function seedCompliantOrgDocuments(orgId: string, ownerId: string, allStaffIds: string[]) {
  const existingDocs = await storage.getComplianceDocsByOrg(orgId);
  const existingCategories = new Set(existingDocs.map(d => d.category));

  const templates = await storage.getAllPolicyTemplates();
  const publishedAt = new Date();
  publishedAt.setDate(publishedAt.getDate() - 30);
  const ackDate = new Date();
  ackDate.setDate(ackDate.getDate() - 14);

  let docsCreated = 0;

  for (const template of templates) {
    if (existingCategories.has(template.category)) {
      continue;
    }

    const templateVersions = await storage.getPolicyTemplateVersionsByTemplate(template.id);
    const latestVersion = templateVersions.length > 0
      ? templateVersions.reduce((a: any, b: any) => a.versionNumber > b.versionNumber ? a : b)
      : null;

    const doc = await storage.createComplianceDoc({
      orgId,
      title: template.title,
      category: template.category,
      description: template.description || null,
      requirementKey: template.requirementKey || null,
      status: "PUBLISHED",
      sourceTemplateId: template.id,
      requireAnnualAck: true,
      assignOnHire: true,
      createdByUserId: ownerId,
    });

    await storage.createComplianceDocVersion({
      documentId: doc.id,
      versionNumber: 1,
      bodyMarkdown: latestVersion?.bodyMarkdown || `## ${template.title}\n\nPolicy content imported from template.`,
      publishedAt,
      createdByUserId: ownerId,
    });

    existingCategories.add(template.category);
    docsCreated++;
  }

  if (docsCreated > 0) {
    console.log(`Created ${docsCreated} compliance documents for compliant org.`);
  }

  const allDocs = await storage.getComplianceDocsByOrg(orgId);
  const publishedDocs = allDocs.filter(d => d.status === "PUBLISHED");

  let assignmentsCreated = 0;
  let acksCreated = 0;

  for (const doc of publishedDocs) {
    const versions = await storage.getComplianceDocVersionsByDoc(doc.id);
    const latestVer = versions.length > 0
      ? versions.reduce((a: any, b: any) => a.versionNumber > b.versionNumber ? a : b)
      : null;
    if (!latestVer) continue;

    for (const userId of allStaffIds) {
      const existingAssignment = await storage.getDocAckAssignmentByUserAndVersion(userId, latestVer.id);
      if (existingAssignment) {
        if (existingAssignment.status !== "ACKNOWLEDGED") {
          await storage.updateDocAckAssignment(existingAssignment.id, { status: "ACKNOWLEDGED" });
        }
        const existingAck = await storage.getDocAcknowledgementByUserAndVersion(userId, latestVer.id);
        if (!existingAck) {
          await storage.createDocAcknowledgement({
            orgId,
            documentVersionId: latestVer.id,
            userId,
          });
          acksCreated++;
        }
        continue;
      }

      const assignment = await storage.createDocAckAssignment({
        orgId,
        documentVersionId: latestVer.id,
        assignedToUserId: userId,
        assignedByUserId: ownerId,
        status: "ACKNOWLEDGED",
      });
      assignmentsCreated++;

      await storage.createDocAcknowledgement({
        orgId,
        documentVersionId: latestVer.id,
        userId,
      });
      acksCreated++;
    }
  }

  if (assignmentsCreated > 0 || acksCreated > 0) {
    console.log(`Compliant org docs: ${assignmentsCreated} assignments created, ${acksCreated} acknowledgements created.`);
  } else {
    console.log("Compliant org documents and acknowledgements already complete.");
  }
}

async function seedCompliantOrg() {
  const compliantEmail = "compliant@protocol4.com";
  const existing = await storage.getUserByEmail(compliantEmail);
  if (existing) {
    const demoEmails = [
      "compliant@protocol4.com",
      "compliant-admin@protocol4.com",
      "compliant-hyg@protocol4.com",
      "compliant-asst@protocol4.com",
      "compliant-fd@protocol4.com",
    ];
    const orgUsers = await db.select().from(users).where(eq(users.orgId, existing.orgId));
    const demoStaffIds = orgUsers.filter(u => demoEmails.includes(u.email)).map(u => u.id);
    await seedCompliantOrgDocuments(existing.orgId, existing.id, demoStaffIds);
    await seedCompliantOrgEvidence(existing);
    console.log("Compliant demo org already exists, skipping...");
    return;
  }

  console.log("Seeding fully compliant demo org...");

  const passwordHash = await bcrypt.hash("demo123", 10);
  const completedDate = new Date();
  completedDate.setDate(completedDate.getDate() - 14);
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() - 30);

  const org = await storage.createOrganization({
    name: "Perfect Smile Dental",
    address: "456 Oak Avenue, Suite 100, Dallas, TX 75201",
    calendarYearStartMonth: 1,
  });

  const owner = await storage.createUser({
    orgId: org.id,
    email: compliantEmail,
    name: "Dr. James Rivera",
    role: "OWNER",
    jobFunction: "Dentist",
    hireDate: new Date("2019-01-10"),
    isActive: true,
    passwordHash,
    emailVerified: true,
  });

  const admin = await storage.createUser({
    orgId: org.id,
    email: "compliant-admin@protocol4.com",
    name: "Maria Santos",
    role: "OFFICE_ADMIN",
    jobFunction: "Office Manager",
    hireDate: new Date("2019-06-01"),
    isActive: true,
    passwordHash,
    emailVerified: true,
  });

  const hygienist = await storage.createUser({
    orgId: org.id,
    email: "compliant-hyg@protocol4.com",
    name: "Rachel Kim",
    role: "STAFF",
    jobFunction: "Hygienist",
    hireDate: new Date("2020-02-15"),
    isActive: true,
    passwordHash,
    emailVerified: true,
  });

  const assistant = await storage.createUser({
    orgId: org.id,
    email: "compliant-asst@protocol4.com",
    name: "David Thompson",
    role: "STAFF",
    jobFunction: "Assistant",
    hireDate: new Date("2021-04-01"),
    isActive: true,
    passwordHash,
    emailVerified: true,
  });

  const frontDesk = await storage.createUser({
    orgId: org.id,
    email: "compliant-fd@protocol4.com",
    name: "Emily Carter",
    role: "STAFF",
    jobFunction: "Front Desk",
    hireDate: new Date("2022-01-15"),
    isActive: true,
    passwordHash,
    emailVerified: true,
  });

  const allStaff = [owner, admin, hygienist, assistant, frontDesk];

  await storage.updateOrganization(org.id, { complianceOfficerUserId: admin.id } as any);

  const allModules = await storage.getAllModules();
  const publishedLibrary = allModules.filter(m => m.source === "LIBRARY" && m.status === "PUBLISHED");

  const certNum = () => `P4-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;

  for (const member of allStaff) {
    for (const mod of publishedLibrary) {
      const assignment = await storage.createAssignment({
        orgId: org.id,
        userId: member.id,
        moduleTemplateId: mod.id,
        dueDate,
        status: "COMPLETED",
      });

      await storage.createQuizAttempt({
        assignmentId: assignment.id,
        userId: member.id,
        completedAt: completedDate,
        score: 85 + Math.floor(Math.random() * 16),
        passed: true,
        answers: [],
      });

      await storage.createCertificate({
        orgId: org.id,
        userId: member.id,
        moduleTemplateId: mod.id,
        assignmentId: assignment.id,
        certificateNumber: certNum(),
      });
    }
  }

  await ensureYearlyTaskInstances(org.id);

  const currentYear = new Date().getFullYear();
  const taskInstances = await storage.getComplianceTaskInstancesByOrg(org.id, currentYear);

  for (const instance of taskInstances) {
    await storage.updateComplianceTaskInstance(instance.id, {
      status: "COMPLETED",
      completedAt: completedDate,
      completedByUserId: owner.id,
      notes: "Completed and documented for annual review.",
    } as any);

    const checklistItems = await storage.getChecklistItemsByInstance(instance.id);
    for (const item of checklistItems) {
      await storage.updateChecklistItem(item.id, {
        isCompleted: true,
        completedAt: completedDate,
        completedByUserId: owner.id,
      } as any);
    }
  }

  await seedCompliantOrgDocuments(org.id, owner.id, allStaff.map(s => s.id));

  await seedCompliantOrgEvidence(owner);

  await storage.createAuditEvent({ orgId: org.id, actorUserId: owner.id, type: "USER_LOGIN", metadata: { email: owner.email } });
  await storage.createAuditEvent({ orgId: org.id, actorUserId: owner.id, type: "CERTIFICATE_GENERATED", metadata: { module: "All training modules", user: "All staff" } });
  await storage.createAuditEvent({ orgId: org.id, actorUserId: owner.id, type: "TASK_STATUS_CHANGED", metadata: { task: "All compliance tasks", status: "COMPLETED" } });

  console.log("Compliant demo org seeded: compliant@protocol4.com / demo123 (Perfect Smile Dental)");
}


