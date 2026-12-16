
document.addEventListener("DOMContentLoaded", () => {

  // ==========================================
  // 1. MOBILE NAVIGATION
  // ==========================================

  const menuToggle = document.getElementById("menuToggle");
  const navigation = document.getElementById("navigation");

  if (menuToggle && navigation) {
    menuToggle.addEventListener("click", () => {
      const open = navigation.classList.toggle("active");
      menuToggle.setAttribute("aria-expanded", String(open));
    });

    navigation.querySelectorAll("a").forEach(link => {
      link.addEventListener("click", () => {
        navigation.classList.remove("active");
        menuToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // ==========================================
  // 2. COPYRIGHT YEAR
  // ==========================================

  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  // ==========================================
  // 3. CALL, WHATSAPP AND CAB BOOKING
  // ==========================================

  const number = "919029511365";

  const waText =
    "Hello, I am interested in Kumar Park Imperial. Please send the project details.";

  const cabText =
    "Hello, I want to book a cab for visiting Kumar Park Imperial.";

  const wa = document.getElementById("whatsappFloat");
  const cab = document.getElementById("cabFloat");
  const call = document.getElementById("callFloat");

  if (wa) {
    wa.href = `https://wa.me/${number}?text=${encodeURIComponent(waText)}`;
    wa.target = "_blank";
    wa.rel = "noopener noreferrer";
  }

  if (cab) {
    cab.href = `https://wa.me/${number}?text=${encodeURIComponent(cabText)}`;
    cab.target = "_blank";
    cab.rel = "noopener noreferrer";
  }

  if (call) {
    call.href = "tel:9029511365";
  }

  // ==========================================
  // 4. SCROLL REVEAL ANIMATIONS
  // ==========================================

  const revealElements = document.querySelectorAll(
    ".section-heading, .overview-grid, .overview-copy, " +
    ".overview-photo, .promo-card, .residence-photo-wrap, " +
    ".residence-copy, .location-copy, .map-frame, " +
    ".lead-form, .form-note"
  );

  revealElements.forEach((element, index) => {
    element.classList.add("kpi-reveal");
    element.classList.add(
      index % 2 === 0 ? "kpi-from-left" : "kpi-from-right"
    );
  });

  if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("kpi-visible");
        } else {
          entry.target.classList.remove("kpi-visible");
        }
      });
    }, { threshold: 0.15 });

    revealElements.forEach(element => revealObserver.observe(element));
  } else {
    revealElements.forEach(element => element.classList.add("kpi-visible"));
  }

  // ==========================================
  // 5. HERO TEXT ANIMATION
  // ==========================================

  const heroContent = document.querySelector(".hero-content");

  if (heroContent) {
    heroContent.classList.add("kpi-hero-reveal");

    requestAnimationFrame(() => {
      heroContent.classList.add("kpi-hero-visible");
    });
  }

  // ==========================================
  // 6. HERO VIDEO
  // ==========================================

  const heroVideo = document.querySelector(".hero-video");

  if (heroVideo) {
    heroVideo.muted = true;
    heroVideo.loop = true;
    heroVideo.playsInline = true;

    const playVideo = heroVideo.play();
    if (playVideo !== undefined) {
      playVideo.catch(() => {});
    }
  }

  // ==========================================
  // 7. GALLERY 3D HOVER
  // ==========================================

  const galleryCards = document.querySelectorAll(".promo-card");

  galleryCards.forEach(card => {
    card.addEventListener("mousemove", event => {
      if (window.matchMedia("(hover: none)").matches) return;

      const rect = card.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;

      const rotateY = ((x - rect.width / 2) / (rect.width / 2)) * 3;
      const rotateX = ((rect.height / 2 - y) / (rect.height / 2)) * 3;

      card.style.transform =
        `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-5px)`;
    });

    card.addEventListener("mouseleave", () => {
      card.style.transform = "";
    });
  });

  // ==========================================
  // 8. FLOATING BUTTON HOVER
  // ==========================================

  [wa, cab, call].forEach(button => {
    if (!button) return;

    button.addEventListener("mouseenter", () => {
      button.classList.add("kpi-float-hover");
    });

    button.addEventListener("mouseleave", () => {
      button.classList.remove("kpi-float-hover");
    });
  });

  // ==========================================
  // 9. POPUP SETTINGS
  // ==========================================

  const popup = document.getElementById("leadPopup");
  const close = document.getElementById("popupClose");

  const submittedKey = "kpi_lead_submitted";
  const nextKey = "kpi_popup_next_show";

  const delay = 30 * 1000;

  let timer = null;

  function isSubmitted() {
    try {
      return localStorage.getItem(submittedKey) === "yes";
    } catch (error) {
      return false;
    }
  }

  function showPopup() {
    if (!popup || isSubmitted()) return;

    popup.classList.add("active");
    popup.setAttribute("aria-hidden", "false");
    document.body.classList.add("popup-open");
  }

  function hidePopup() {
    if (!popup) return;

    popup.classList.remove("active");
    popup.setAttribute("aria-hidden", "true");
    document.body.classList.remove("popup-open");

    if (!isSubmitted()) {
      try {
        localStorage.setItem(
          nextKey,
          String(Date.now() + delay)
        );
      } catch (error) {}

      clearTimeout(timer);
      timer = setTimeout(showPopup, delay);
    }
  }

  if (close) {
    close.addEventListener("click", hidePopup);
  }

  if (popup) {
    popup.addEventListener("click", event => {
      if (event.target === popup) {
        hidePopup();
      }
    });
  }

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && popup?.classList.contains("active")) {
      hidePopup();
    }
  });

  // ==========================================
  // 10. MONGODB FORM SUBMISSION
  // ==========================================

  async function handleLeadSubmit(event) {
    event.preventDefault();

    const form = event.currentTarget;

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    // "I'm not a robot" checkbox: must be ticked to submit
    const humanBox = form.querySelector('input[name="human"]');

    if (humanBox && !humanBox.checked) {
      humanBox.setCustomValidity(
        "Please tick the box to confirm you are not a robot."
      );
      humanBox.reportValidity();
      return;
    }

    const data = new FormData(form);

    const lead = {
      name: String(data.get("name") || "").trim(),
      phone: String(data.get("mobile") || "").replace(/\D/g, ""),
      email: String(data.get("email") || "").trim()
    };

    if (!lead.name || !/^[0-9]{10}$/.test(lead.phone) || !lead.email) {
      alert("Please enter valid details.");
      return;
    }

    const button = form.querySelector('[type="submit"]');

    if (button) {
      button.disabled = true;
      button.textContent = "Submitting...";
    }

    try {
      const response = await fetch("/api/enquiries", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(lead)
      });

      const contentType = response.headers.get("content-type") || "";

      if (!contentType.includes("application/json")) {
        throw new Error(
          "Server returned HTML instead of JSON. Check server.js."
        );
      }

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Enquiry submission failed.");
      }

      try {
        localStorage.setItem(submittedKey, "yes");
        localStorage.removeItem(nextKey);
      } catch (error) {}

      clearTimeout(timer);

      form.reset();

      if (popup) {
        popup.classList.remove("active");
        popup.setAttribute("aria-hidden", "true");
      }

      document.body.classList.remove("popup-open");

      alert(
        "Thank you! Your enquiry has been received successfully. Our team will contact you soon."
      );

    } catch (error) {
      console.error("Enquiry submission error:", error);
      alert(error.message || "Something went wrong. Please try again.");

    } finally {
      if (button) {
        button.disabled = false;
        button.textContent =
          form.id === "popupForm" ? "Submit Details" : "Submit Enquiry";
      }
    }
  }

  ["popupForm", "enquiryForm"].forEach(id => {
    const form = document.getElementById(id);

    if (form) {
      form.addEventListener("submit", handleLeadSubmit);
    }
  });

  // ==========================================
  // 11. POPUP FIRST DISPLAY
  // ==========================================

  function schedulePopup() {
    if (!popup || isSubmitted()) return;

    let next = 0;

    try {
      next = Number(localStorage.getItem(nextKey) || 0);
    } catch (error) {}

    if (next > Date.now()) {
      timer = setTimeout(showPopup, next - Date.now());
    } else {
      showPopup();
    }
  }

  schedulePopup();

  // ==========================================
  // 12. POPUP ANIMATION
  // ==========================================

  if (popup) {
    const popupBox = popup.querySelector(".popup-box");

    if (popupBox) {
      popupBox.classList.add("kpi-popup-animation");
    }
  }

  // ==========================================
  // 13. SCROLL INDICATOR
  // ==========================================

  const scrollCue = document.querySelector(".scroll-cue");

  if (scrollCue) {
    scrollCue.classList.add("kpi-scroll-animation");
  }

  // ==========================================
  // 14. REDUCED MOTION ACCESSIBILITY
  // ==========================================

  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  if (reduceMotion) {
    document.documentElement.classList.add("kpi-reduced-motion");
  }

  // ==========================================
  // 15. FLOOR PLANS REPEAT SCROLL ANIMATION
  // ==========================================

  const floorPlanCards = document.querySelectorAll(".floor-plan-card");

  if (floorPlanCards.length) {
    if (reduceMotion) {
      floorPlanCards.forEach(card => card.classList.add("is-visible"));

    } else if ("IntersectionObserver" in window) {

      floorPlanCards.forEach((card, index) => {
        card.classList.add("reveal-ready");
        card.style.transitionDelay = `${index * 140}ms`;
      });

      const floorPlanObserver = new IntersectionObserver(entries => {
        entries.forEach(entry => {

          if (entry.isIntersecting) {
            // Card enters screen: play animation
            entry.target.classList.add("is-visible");

          } else {
            // Card leaves screen: reset animation
            entry.target.classList.remove("is-visible");
          }

        });
      }, {
        threshold: 0.15
      });

      floorPlanCards.forEach(card => {
        floorPlanObserver.observe(card);
      });

    } else {
      floorPlanCards.forEach(card => card.classList.add("is-visible"));
    }
  }

});
