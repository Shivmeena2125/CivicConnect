# CivicConnect — Complete Learning Guide, Code Breakdown & 40+ Technical Cross-Questions

> 🎓 **Welcome, Student!**  
> Yeh guide tumhare B.Tech 4th-year college project presentation aur viva ke liye tayyar ki gayi hai.

---

## Part 1: Project Overview aur Architecture

CivicConnect ek **Smart Public Issue Reporting & Resolution System** hai.

### Phase 1 (Current Working Implementation):
- **Role:** Sirf Citizen Dashboard.
- **Tech Stack:** HTML5, CSS3, Vanilla JavaScript (ES6+ Modules), Browser `localStorage`.
- **Key Pattern:** **Service Layer Pattern** — UI components (`complaintForm.js`, `complaintList.js`, etc.) directly storage se baat nahi karte; woh beech ki `complaintService.js` se baat karte hain.

### Phase 2 (Future Scope):
- **Backend:** Java 17 + Spring Boot 3 (REST Controllers, Spring Data JPA, Spring Security + JWT).
- **Database:** MySQL relational database.
- **Other Portals:** Municipal Admin Portal aur Department Staff Portal.

---

## Part 2: Top Technical Viva Cross-Questions (Quick Reference)

1. **GitHub Pages par Jekyll issue kya tha?**
   - GitHub Pages by default `README.md` ko Markdown documentation ki tarah render kar deta hai agar root par sahi `index.html` aur `.nojekyll` na ho. Humne root par direct Citizen Dashboard ka `index.html` rakha aur `.nojekyll` file add ki taaki static HTML/CSS/JS direct render ho.

2. **Image compression kaise hoti hai?**
   - HTML5 `<canvas>` API se image ko client-side par 800px max dimension aur 75% quality JPEG mein compress kiya jata hai taaki `localStorage` quota crash na ho.

3. **Debounce kya hai?**
   - Search input par typing ke dauran har keystroke par algorithm na chale, balki 150ms wait kare, iske liye `setTimeout` use kiya gaya hai.
