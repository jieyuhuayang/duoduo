// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: createDashboardShareManager  (minified: fEe, daemon.pretty.js:91489)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.9 — first release whose bundle holds this declaration; body changed in v0.8.10 (maps/history_daemon.json)
// locals: 43 renamed — 5 from the code at the binding (rule), 38 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.9 (high): A share lasts 60 minutes by default, a new share replaces the old one, and a daemon restart ends it. The link carries its own key: send it only to the owner. Requires tailcat v0.7.0 on the host.
// changelog v0.8.10 (medium): `duoduo dashboard share --public` opens a second link that may be given to others; both can run at once, and starting one kind replaces only the running share of that kind.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function createDashboardShareManager(options) {
    let deps = options.deps ?? syt,
        slots = {
            owner: createShareSlot("owner"),
            public: createShareSlot("public")
        },
        shareKinds = ["owner", "public"];
    return {
        share: (ownerTtlMinutes = DASHBOARD_SHARE_DEFAULT_TTL_MINUTES, ownerMaxViewers) => slots.owner.start(ownerTtlMinutes, ownerMaxViewers),
        sharePublic: (publicTtlMinutes = DASHBOARD_SHARE_DEFAULT_TTL_MINUTES, publicMaxViewers) => slots.public.start(publicTtlMinutes, publicMaxViewers),
        status: () => ({
            shares: shareKinds.flatMap(statusKind => {
                let shareStatus = slots[statusKind].status();
                return shareStatus ? [shareStatus] : []
            })
        }),
        stop: stopKind => ({
            stopped: (stopKind ? [stopKind] : shareKinds).filter(candidateKind => slots[candidateKind].stop())
        })
    };

    function createShareSlot(shareKind) {
        let current = null,
            generation = 0,
            staleStartError = failedShare => new DashboardShareError(failedShare?.noticed.has("pin_lockout") ? "the share was ended by wrong PINs while it was starting; start a new share" : "the share was stopped or replaced while it was starting");

        function closeListener(closingShare) {
            let listener = closingShare.listener;
            closingShare.listener = void 0, listener?.close().catch(() => {})
        }

        function clearShare(clearedShare) {
            clearedShare.timer && clearTimeout(clearedShare.timer), current === clearedShare && (current = null), closeListener(clearedShare)
        }

        function noticeOnce(noticeShare, noticeEvent) {
            noticeShare.noticed.has(noticeEvent) || (noticeShare.noticed.add(noticeEvent), options.onNotice?.({
                event: noticeEvent,
                kind: noticeShare.kind,
                expires_at: noticeShare.expiresAt ?? null
            }))
        }

        function endShare(endingShare) {
            endingShare.ending = !0, endingShare.timer && clearTimeout(endingShare.timer), current === endingShare && (current = null), endingShare.listener?.refuse(), endingShare.child ? endingShare.child.end() : closeListener(endingShare)
        }
        async function startShare(ttlMinutes, requestedViewers) {
            let startGeneration = ++generation;
            if (!Number.isInteger(ttlMinutes) || ttlMinutes <= 0) throw new DashboardShareError("ttl_minutes must be a positive integer");
            if (requestedViewers !== void 0 && (!Number.isSafeInteger(requestedViewers) || requestedViewers <= 0)) throw new DashboardShareError("max_viewers must be a positive integer");
            let maxViewers = requestedViewers ?? DASHBOARD_SHARE_DEFAULT_MAX_VIEWERS[shareKind],
                ttlMs = ttlMinutes * 6e4;
            if (ttlMs > lEe) throw new DashboardShareError(`ttl_minutes must be at most ${Math.floor(lEe/6e4)}`);
            let trimmed = (await deps.readTailcatVersion()).trim();
            if (startGeneration !== generation) throw staleStartError();
            if (trimmed !== TAILCAT_PINNED_VERSION) throw new DashboardShareError(`tailcat ${trimmed||"(unknown version)"} does not match the pinned ${TAILCAT_PINNED_VERSION} the remote page is built from; install tailcat ${TAILCAT_PINNED_VERSION}`);
            current && endShare(current);
            let share = {
                kind: shareKind,
                pin: generateSharePin(),
                maxViewers,
                noticed: new Set
            };
            current = share;
            let shareListener;
            try {
                shareListener = await options.openListener(shareKind, {
                    expiresAt: () => share.expiresAt ?? null,
                    pin: share.pin,
                    onLockout: () => {
                        current === share && endShare(share), noticeOnce(share, "pin_lockout")
                    },
                    onProbe: () => noticeOnce(share, "probe"),
                    maxViewers
                })
            } catch (err) {
                throw clearShare(share), new DashboardShareError(`cannot open the share listener: ${err instanceof Error?err.message:String(err)}`)
            }
            if (share.listener = shareListener, startGeneration !== generation || current !== share) throw endShare(share), staleStartError(share);
            let address;
            try {
                let tailcatChild = deps.spawnTailcat(buildTailcatServeArgs(shareListener.socketPath));
                share.child = tailcatChild, tailcatChild.once("exit", () => {
                    share.expiresAt && !share.ending && noticeOnce(share, "tunnel_lost"), clearShare(share)
                });
                let spawned = !1;
                tailcatChild.once("spawn", () => {
                    spawned = !0
                }), tailcatChild.once("error", () => {
                    spawned || clearShare(share)
                }), address = await ayt(tailcatChild)
            } catch (err) {
                throw endShare(share), err
            }
            if (startGeneration !== generation || current !== share) throw endShare(share), staleStartError(share);
            share.startedAt = new Date(deps.now()).toISOString();
            let expiresAtIso = new Date(deps.now() + ttlMs).toISOString();
            return share.expiresAt = expiresAtIso, share.timer = setTimeout(() => endShare(share), ttlMs), share.timer.unref?.(), {
                address,
                links: buildDashboardShareLinks(buildDashboardShareUrl(shareKind, address, expiresAtIso)),
                expires_at: expiresAtIso,
                pin: share.pin,
                max_viewers: maxViewers
            }
        }
        return {
            start: startShare,
            status() {
                return current?.expiresAt ? {
                    kind: shareKind,
                    started_at: current.startedAt,
                    expires_at: current.expiresAt,
                    max_viewers: current.maxViewers,
                    viewers: current.listener?.viewers() ?? 0,
                    ...current.listener?.stats()
                } : null
            },
            stop() {
                return generation++, current ? (endShare(current), !0) : !1
            }
        }
    }
}
