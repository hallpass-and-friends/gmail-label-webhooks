// Draws the dispatch board and the technical view. Every value from a delivery is set with textContent,
// never as HTML, so an email subject can't inject markup into the page.
(function () {
  const seen = new Set();
  let firstRender = true;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text !== undefined && text !== null) {
      node.textContent = text;
    }
    return node;
  }

  function time(iso) {
    if (!iso) {
      return "";
    }
    return new Date(iso).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }

  function fields(pairs) {
    const list = element("dl");
    for (const [label, value, missingText] of pairs) {
      list.append(element("dt", null, label));
      list.append(value ? element("dd", null, value) : element("dd", "missing", missingText));
    }
    return list;
  }

  function openLink(href) {
    const link = element("a", "open", "Open email in Gmail");
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener";
    return link;
  }

  // A slip seen for the first time after the page loaded gets one highlight, so new arrivals are easy to spot.
  function markNew(slip, key) {
    if (!seen.has(key) && !firstRender) {
      slip.classList.add("arrived");
    }
    seen.add(key);
    return slip;
  }

  function jobSlip(card) {
    const slip = element("article", "slip job");
    slip.append(element("p", "number", `Work order ${card.threadId.slice(-6).toUpperCase()}`));
    slip.append(element("h3", null, card.subject));
    slip.append(
      fields([
        ["Customer", card.customer],
        ["Address", card.address, "Not found in the email"],
        ["Received", time(card.receivedAt)],
        ["Emails", card.messages > 1 ? `${card.messages} in this thread` : "1"],
      ]),
    );
    const footer = element("div", "footer");
    footer.append(openLink(card.link));
    if (card.repliedAt) {
      footer.append(element("span", "stamp", `Replied ${time(card.repliedAt)}`));
    }
    slip.append(footer);
    return markNew(slip, `job:${card.threadId}:${card.receivedAt}`);
  }

  function alertSlip(card) {
    const slip = element("article", "slip alert");
    slip.append(element("p", "number", `Urgent call · ${time(card.receivedAt)}`));
    slip.append(element("h3", null, card.subject));
    slip.append(fields([["From", card.from]]));
    slip.append(slackPreview(card));
    slip.append(openLink(card.link));
    return markNew(slip, `alert:${card.id}`);
  }

  function slackPreview(card) {
    const preview = element("div", "slack");
    preview.append(element("p", "source", "Posted to Slack"));
    const headline = element("p");
    headline.append(element("strong", null, "\u{1F6A8} Urgent: "), element("span", "subject", card.subject));
    preview.append(headline);
    preview.append(element("p", null, `From: ${card.from}`));
    if (card.snippet) {
      preview.append(element("blockquote", null, card.snippet));
    }
    return preview;
  }

  function booksSlip(card) {
    const slip = element("article", "slip books");
    slip.append(element("p", "number", `Bookkeeping copy · ${time(card.receivedAt)}`));
    slip.append(element("h3", null, card.subject));
    slip.append(
      fields([
        ["Vendor", card.vendor],
        ["Attached", card.attachments.join(", "), "No attachments"],
      ]),
    );
    slip.append(openLink(card.link));
    return markNew(slip, `books:${card.id}`);
  }

  function fillColumn(container, items, render, emptyText) {
    const slips = container.querySelector(".slips");
    container.querySelector(".count").textContent = String(items.length);
    slips.replaceChildren(...(items.length ? items.map(render) : [element("p", "empty", emptyText)]));
  }

  function renderBoard(root, board) {
    fillColumn(root.querySelector(".jobs"), board.jobs, jobSlip, "No work orders yet. Label an email “Work Order” in the demo mailbox.");
    fillColumn(root.querySelector(".alerts"), board.alerts, alertSlip, "No urgent calls.");
    fillColumn(root.querySelector(".books"), board.bookkeeping, booksSlip, "Nothing for the bookkeeper.");
    firstRender = false;
  }

  // Rows whose details are open, kept across refreshes so the 5-second update doesn't close them.
  const openDetails = new Set();

  // With details on (the private view only), each row can expand to show exactly what arrived:
  // the payload for a signed delivery, or the start of the body for a rejected one.
  function renderDeliveries(tbody, deliveries, options) {
    const withDetails = Boolean(options && options.details);
    const columns = withDetails ? 7 : 6;
    const rows = [];
    for (const record of deliveries) {
      const key = `${record.receivedAt}|${record.deliveryId}`;
      const row = element("tr");
      row.append(element("td", null, time(record.receivedAt)));
      row.append(element("td", null, record.endpoint));
      row.append(element("td", "id", record.deliveryId));
      row.append(element("td", `badge ${record.signatureValid ? "good" : "bad"}`, record.signatureValid ? "Valid" : "Rejected"));
      row.append(element("td", null, record.duplicate ? "Yes" : "No"));
      row.append(element("td", null, record.attempt === null ? "" : String(record.attempt)));
      rows.push(row);

      if (withDetails) {
        const open = openDetails.has(key);
        const cell = element("td");
        const button = element("button", "details-toggle", open ? "Hide" : "Show");
        button.type = "button";
        button.setAttribute("aria-expanded", String(open));
        cell.append(button);
        row.append(cell);

        const detailRow = element("tr", "detail-row");
        detailRow.hidden = !open;
        const detailCell = element("td");
        detailCell.colSpan = columns;
        detailCell.append(element("p", "detail-label", record.signatureValid ? "Payload as received" : "Start of the rejected body (never parsed)"));
        detailCell.append(element("pre", null, record.signatureValid ? JSON.stringify(record.payload, null, 2) : record.bodyPreview || ""));
        detailRow.append(detailCell);
        rows.push(detailRow);

        button.addEventListener("click", function () {
          const show = detailRow.hidden;
          detailRow.hidden = !show;
          button.textContent = show ? "Hide" : "Show";
          button.setAttribute("aria-expanded", String(show));
          if (show) {
            openDetails.add(key);
          } else {
            openDetails.delete(key);
          }
        });
      }
    }
    if (rows.length === 0) {
      const row = element("tr");
      const cell = element("td", null, "No deliveries yet.");
      cell.colSpan = columns;
      row.append(cell);
      rows.push(row);
    }
    tbody.replaceChildren(...rows);
  }

  window.DispatchBoard = { renderBoard, renderDeliveries, time };
})();
