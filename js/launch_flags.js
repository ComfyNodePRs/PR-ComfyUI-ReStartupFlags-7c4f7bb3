import { app } from "../../scripts/app.js";

const STYLE = `
.launch-flags-popup {
    padding: 14px;
    min-width: 300px;
    max-height: 80vh;
    overflow-y: auto;
    background: var(--comfy-menu-bg);
    border: 1px solid var(--border-color, #555);
    border-radius: 6px;
    font-family: sans-serif;
    font-size: 13px;
    color: var(--fg-color, #ddd);
    box-shadow: 0 4px 16px rgba(0,0,0,0.4);
}
.launch-flags-popup h3 {
    margin: 0 0 10px 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--fg-color, #ddd);
}
.lf-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 3px 0;
}
.lf-row label {
    cursor: pointer;
    flex: 1;
}
.lf-row input[type="radio"],
.lf-row input[type="checkbox"] {
    cursor: pointer;
    width: 16px;
    height: 16px;
    flex-shrink: 0;
}
.lf-desc {
    display: block;
    font-size: 11px;
    color: var(--descrip-text, #999);
    margin-top: 1px;
}
.lf-indent {
    margin-left: 24px;
    padding-left: 8px;
    border-left: 2px solid var(--border-color, #444);
}
.lf-indent.disabled {
    opacity: 0.4;
    pointer-events: none;
}
.lf-value-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 3px 0;
}
.lf-value-row input[type="checkbox"] {
    cursor: pointer;
    width: 16px;
    height: 16px;
    flex-shrink: 0;
}
.lf-value-row label {
    cursor: pointer;
    white-space: nowrap;
}
.lf-text-input {
    flex: 1;
    padding: 4px 8px;
    background: var(--comfy-input-bg, #333);
    color: var(--fg-color, #ddd);
    border: 1px solid var(--border-color, #555);
    border-radius: 4px;
    font-size: 12px;
    font-family: monospace;
}
.lf-text-input:disabled {
    opacity: 0.4;
}
.lf-text-input::placeholder {
    color: var(--descrip-text, #777);
}
.lf-num-input {
    width: 70px;
    padding: 4px 8px;
    background: var(--comfy-input-bg, #333);
    color: var(--fg-color, #ddd);
    border: 1px solid var(--border-color, #555);
    border-radius: 4px;
    font-size: 12px;
    font-family: monospace;
}
.lf-num-input:disabled {
    opacity: 0.4;
}
.lf-num-input::placeholder {
    color: var(--descrip-text, #777);
}
.lf-help {
    font-size: 11px;
    color: var(--descrip-text, #999);
    margin: 1px 0 4px 24px;
}
.launch-flags-restart-btn {
    display: block;
    width: 100%;
    margin-top: 12px;
    padding: 8px 12px;
    background: #e74c3c;
    color: white;
    border: none;
    border-radius: 4px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
}
.launch-flags-restart-btn:hover {
    background: #c0392b;
}
.launch-flags-restart-btn:disabled {
    background: #666;
    cursor: default;
}
.launch-flags-status {
    margin-top: 6px;
    font-size: 11px;
    color: var(--descrip-text, #999);
    text-align: center;
}
`;

function makeLabeledRow(tag, name, id, value, checked, flag) {
    const row = document.createElement("div");
    row.className = "lf-row";

    const input = document.createElement("input");
    input.type = tag;
    if (name) input.name = name;
    input.id = id;
    if (value !== undefined) input.value = value;
    input.checked = checked;

    const lbl = document.createElement("label");
    lbl.htmlFor = id;
    const nameSpan = document.createElement("span");
    nameSpan.textContent = flag.label;
    lbl.appendChild(nameSpan);
    if (flag.description) {
        const descSpan = document.createElement("span");
        descSpan.className = "lf-desc";
        descSpan.textContent = flag.description;
        lbl.appendChild(descSpan);
    }

    row.appendChild(input);
    row.appendChild(lbl);
    return { row, input };
}

app.registerExtension({
    name: "MyUtils.LaunchFlags",

    async setup() {
        const styleEl = document.createElement("style");
        styleEl.textContent = STYLE;
        document.head.appendChild(styleEl);

        let popupEl = null;

        async function fetchFlags() {
            try {
                const resp = await fetch("/launch_flags/get");
                return await resp.json();
            } catch (e) {
                console.error("[LaunchFlags] Failed to fetch flags:", e);
                return null;
            }
        }

        function buildPopup(data) {
            const container = document.createElement("div");
            container.className = "launch-flags-popup";

            const title = document.createElement("h3");
            title.textContent = "Launch Flags";
            container.appendChild(title);

            // ── 1. --listen ──
            const listenRow = document.createElement("div");
            listenRow.className = "lf-value-row";
            const listenCb = document.createElement("input");
            listenCb.type = "checkbox";
            listenCb.id = "lf-listen";
            listenCb.checked = data.listen.enabled;
            const listenLbl = document.createElement("label");
            listenLbl.htmlFor = "lf-listen";
            listenLbl.textContent = "--listen";
            const listenInput = document.createElement("input");
            listenInput.type = "text";
            listenInput.className = "lf-text-input";
            listenInput.placeholder = "0.0.0.0,:: (default)";
            listenInput.value = data.listen.address || "";
            listenInput.disabled = !data.listen.enabled;
            listenCb.addEventListener("change", () => {
                listenInput.disabled = !listenCb.checked;
                if (listenCb.checked) listenInput.focus();
            });
            listenRow.appendChild(listenCb);
            listenRow.appendChild(listenLbl);
            listenRow.appendChild(listenInput);
            container.appendChild(listenRow);

            const listenHelp = document.createElement("div");
            listenHelp.className = "lf-help";
            listenHelp.textContent = "Leave blank to listen on all interfaces (0.0.0.0,::). Separate multiple IPs with commas.";
            container.appendChild(listenHelp);

            // ── 2. Attention radio group ──
            const attDefault = makeLabeledRow("radio", "attention", "lf-att-default", "", !data.active_attention, {
                label: "No Attention Flag", description: ""
            });
            container.appendChild(attDefault.row);

            const attIndent = document.createElement("div");
            attIndent.className = "lf-indent";
            for (const flag of data.attention_flags) {
                const { row, input } = makeLabeledRow("radio", "attention", "lf-att-" + flag.key, flag.key, data.active_attention === flag.key, flag);
                attIndent.appendChild(row);
            }
            container.appendChild(attIndent);

            // ── 3. --disable-xformers (first standalone) ──
            const standaloneCbs = [];
            const xformersFlag = data.standalone_flags.find(f => f.key === "--disable-xformers");
            if (xformersFlag) {
                const { row, input } = makeLabeledRow("checkbox", null, "lf-standalone-" + xformersFlag.key, undefined, data.active_standalone.includes(xformersFlag.key), xformersFlag);
                input.dataset.flagKey = xformersFlag.key;
                standaloneCbs.push(input);
                container.appendChild(row);
            }

            // ── 4. --cache-none ──
            const cacheFlag = data.standalone_flags.find(f => f.key === "--cache-none");
            if (cacheFlag) {
                const { row, input } = makeLabeledRow("checkbox", null, "lf-standalone-" + cacheFlag.key, undefined, data.active_standalone.includes(cacheFlag.key), cacheFlag);
                input.dataset.flagKey = cacheFlag.key;
                standaloneCbs.push(input);
                container.appendChild(row);
            }

            // ── 5. VRAM radio group ──
            const vramDefault = makeLabeledRow("radio", "vram", "lf-vram-default", "", !data.active_vram, {
                label: "No VRAM Flag", description: ""
            });
            container.appendChild(vramDefault.row);

            const vramIndent = document.createElement("div");
            vramIndent.className = "lf-indent";
            for (const flag of data.vram_flags) {
                const { row, input } = makeLabeledRow("radio", "vram", "lf-vram-" + flag.key, flag.key, data.active_vram === flag.key, flag);
                vramIndent.appendChild(row);
            }
            container.appendChild(vramIndent);

            // ── 6. --reserve-vram ──
            const rvRow = document.createElement("div");
            rvRow.className = "lf-value-row";
            const rvCb = document.createElement("input");
            rvCb.type = "checkbox";
            rvCb.id = "lf-reserve-vram";
            rvCb.checked = data.reserve_vram.enabled;
            const rvLbl = document.createElement("label");
            rvLbl.htmlFor = "lf-reserve-vram";
            rvLbl.textContent = "--reserve-vram";
            const rvInput = document.createElement("input");
            rvInput.type = "number";
            rvInput.className = "lf-num-input";
            rvInput.placeholder = "GB";
            rvInput.step = "0.5";
            rvInput.min = "0";
            rvInput.value = data.reserve_vram.value || "";
            rvInput.disabled = !data.reserve_vram.enabled;
            rvCb.addEventListener("change", () => {
                rvInput.disabled = !rvCb.checked;
                if (rvCb.checked) rvInput.focus();
            });
            rvRow.appendChild(rvCb);
            rvRow.appendChild(rvLbl);
            rvRow.appendChild(rvInput);
            container.appendChild(rvRow);

            const rvHelp = document.createElement("div");
            rvHelp.className = "lf-help";
            rvHelp.textContent = "Amount of VRAM in GB to reserve for OS/other software.";
            container.appendChild(rvHelp);

            // ── 7. --fast-disk ──
            const fastDiskFlag = data.standalone_flags.find(f => f.key === "--fast-disk");
            if (fastDiskFlag) {
                const { row, input } = makeLabeledRow("checkbox", null, "lf-standalone-" + fastDiskFlag.key, undefined, data.active_standalone.includes(fastDiskFlag.key), fastDiskFlag);
                input.dataset.flagKey = fastDiskFlag.key;
                standaloneCbs.push(input);
                container.appendChild(row);
            }

            // ── 8. --disable-smart-memory ──
            const dsmFlag = data.standalone_flags.find(f => f.key === "--disable-smart-memory");
            if (dsmFlag) {
                const { row, input } = makeLabeledRow("checkbox", null, "lf-standalone-" + dsmFlag.key, undefined, data.active_standalone.includes(dsmFlag.key), dsmFlag);
                input.dataset.flagKey = dsmFlag.key;
                standaloneCbs.push(input);
                container.appendChild(row);
            }

            // ── 9. --fast ──
            const { row: fastEnableRow, input: fastEnableCb } = makeLabeledRow("checkbox", null, "lf-fast-enable", undefined, data.active_fast.enabled, {
                label: "--fast", description: "Experimental performance optimizations"
            });
            container.appendChild(fastEnableRow);

            const fastAllItem = document.createElement("div");
            fastAllItem.className = "lf-row";
            fastAllItem.style.marginLeft = "24px";
            const fastAllCb = document.createElement("input");
            fastAllCb.type = "checkbox";
            fastAllCb.id = "lf-fast-all";
            fastAllCb.checked = data.active_fast.enabled && data.active_fast.all;
            const fastAllLbl = document.createElement("label");
            fastAllLbl.htmlFor = "lf-fast-all";
            fastAllLbl.textContent = "All (enable everything)";
            fastAllItem.appendChild(fastAllCb);
            fastAllItem.appendChild(fastAllLbl);
            container.appendChild(fastAllItem);

            const fastSubOpts = document.createElement("div");
            fastSubOpts.className = "lf-indent";

            const fastOptionCbs = [];
            for (const opt of data.fast_options) {
                const { row, input } = makeLabeledRow("checkbox", null, "lf-fast-" + opt.key, undefined, data.active_fast.all || data.active_fast.options.includes(opt.key), opt);
                input.dataset.fastKey = opt.key;
                fastOptionCbs.push(input);
                fastSubOpts.appendChild(row);
            }
            container.appendChild(fastSubOpts);

            // Fast interactivity
            function updateFastState() {
                const enabled = fastEnableCb.checked;
                const all = fastAllCb.checked;
                fastAllItem.style.opacity = enabled ? "1" : "0.4";
                fastAllItem.style.pointerEvents = enabled ? "auto" : "none";
                fastSubOpts.classList.toggle("disabled", !enabled || all);
                if (all && enabled) {
                    fastOptionCbs.forEach(cb => cb.checked = true);
                }
            }
            fastEnableCb.addEventListener("change", updateFastState);
            fastAllCb.addEventListener("change", updateFastState);
            fastOptionCbs.forEach(cb => {
                cb.addEventListener("change", () => {
                    if (!cb.checked) fastAllCb.checked = false;
                    if (fastOptionCbs.every(c => c.checked)) fastAllCb.checked = true;
                });
            });
            updateFastState();

            // ── Restart button ──
            const restartBtn = document.createElement("button");
            restartBtn.className = "launch-flags-restart-btn";
            restartBtn.textContent = "Apply & Restart Server";
            container.appendChild(restartBtn);

            const statusEl = document.createElement("div");
            statusEl.className = "launch-flags-status";
            container.appendChild(statusEl);

            restartBtn.addEventListener("click", async () => {
                // Gather attention
                const attChecked = container.querySelector('input[name="attention"]:checked');
                const attention = attChecked ? attChecked.value || null : null;

                // Gather vram
                const vramChecked = container.querySelector('input[name="vram"]:checked');
                const vram = vramChecked ? vramChecked.value || null : null;

                const payload = {
                    attention: attention,
                    vram: vram,
                    standalone: standaloneCbs.filter(cb => cb.checked).map(cb => cb.dataset.flagKey),
                    listen: {
                        enabled: listenCb.checked,
                        address: listenInput.value.trim(),
                    },
                    reserve_vram: {
                        enabled: rvCb.checked,
                        value: rvInput.value.trim(),
                    },
                    fast: { enabled: false },
                };

                if (fastEnableCb.checked) {
                    payload.fast.enabled = true;
                    if (fastAllCb.checked) {
                        payload.fast.all = true;
                        payload.fast.options = [];
                    } else {
                        payload.fast.all = false;
                        payload.fast.options = fastOptionCbs
                            .filter(cb => cb.checked)
                            .map(cb => cb.dataset.fastKey);
                    }
                }

                restartBtn.disabled = true;
                restartBtn.textContent = "Restarting...";
                statusEl.textContent = "Server is restarting. Please refresh the page in a few seconds.";

                try {
                    await fetch("/launch_flags/set", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(payload),
                    });
                } catch (e) {
                    // Expected — server dies mid-response
                }
            });

            return container;
        }

        function onDocClick(e) {
            if (popupEl && !popupEl.contains(e.target) && !e.target.closest(".launch-flags-trigger")) {
                popupEl.remove();
                popupEl = null;
                document.removeEventListener("mousedown", onDocClick);
            }
        }

        async function togglePopup(anchorEl) {
            if (popupEl) {
                popupEl.remove();
                popupEl = null;
                document.removeEventListener("mousedown", onDocClick);
                return;
            }

            const flagData = await fetchFlags();
            if (!flagData) return;

            popupEl = buildPopup(flagData);
            document.body.appendChild(popupEl);

            const rect = anchorEl.getBoundingClientRect();
            popupEl.style.position = "fixed";
            popupEl.style.zIndex = "99999";
            popupEl.style.top = (rect.bottom + 4) + "px";
            popupEl.style.right = (window.innerWidth - rect.right) + "px";

            setTimeout(() => {
                document.addEventListener("mousedown", onDocClick);
            }, 0);
        }

        try {
            const { ComfyButton } = await import("../../scripts/ui/components/button.js");
            const { ComfyButtonGroup } = await import("../../scripts/ui/components/buttonGroup.js");

            const btn = new ComfyButton({
                icon: "rocket-launch",
                tooltip: "Launch Flags",
                action: () => togglePopup(btn.element),
                classList: "comfyui-button comfyui-menu-mobile-collapse",
            });
            btn.element.classList.add("launch-flags-trigger");

            const group = new ComfyButtonGroup(btn.element);
            app.menu?.settingsGroup.element.before(group.element);
        } catch (e) {
            console.warn("[LaunchFlags] Could not add top-bar button:", e);
        }
    },
});
