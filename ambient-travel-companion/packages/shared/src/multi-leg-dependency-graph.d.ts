/**
 * Multi-Leg Dependency Tracking
 *
 * Tracks itinerary leg relationships and enables automatic downstream
 * recomputation when upstream flight details change.
 *
 * Maintains a dependency graph of legs where:
 * - Each leg can have zero or more downstream legs
 * - Changing an upstream leg triggers recomputation of all affected downstream legs
 * - Prevents duplicate processing and inconsistent recovery states
 */
export type LegId = string;
export declare enum ConnectionType {
    DIRECT = "direct",
    VIA_TRANSFER = "via_transfer",
    MULTI_LEG = "multi_leg"
}
export interface DownstreamDependency {
    legId: LegId;
    transferMinutes: number;
    connectionType: ConnectionType;
    minimumConnectionMinutes: number;
    riskIfMissed: 'HIGH' | 'MEDIUM' | 'LOW';
}
/**
 * Dependency graph for multi-leg itinerary tracking
 *
 * Maps each leg ID to its downstream dependencies and upstream dependents.
 * When an upstream leg's arrival time changes, all downstream legs
 * are automatically flagged for recomputation.
 */
export declare class MultiLegDependencyGraph {
    private downstreamMap;
    private upstreamMap;
    private legMetadata;
    /**
     * Add a leg to the dependency graph with its downstream connections
     *
     * @param legId Unique identifier for this leg
     * @param scheduledArrival Epoch milliseconds of scheduled arrival
     * @param delayMinutes Expected delay in minutes
     * @param flightNumber Flight number
     * @param route Route string (e.g., 'SFO → JFK')
     * @param downstreamDependencies Dependencies to downstream legs
     */
    addLeg(legId: LegId, scheduledArrival: number, delayMinutes: number, flightNumber: string, route: string, downstreamDependencies: DownstreamDependency[]): void;
    /**
     * Get all downstream legs that depend on this leg (directly or transitively)
     *
     * @param legId The leg to find downstream for
     * @returns Array of leg IDs that are downstream, including transitive dependencies
     */
    getAllDownstream(legId: LegId): LegId[];
    /**
     * Get all upstream legs that affect this leg (directly or transitively)
     *
     * @param legId The leg to find upstream for
     * @returns Array of leg IDs that are upstream, including transitive dependencies
     */
    getAllUpstream(legId: LegId): LegId[];
    /**
     * Get direct downstream dependencies for a leg
     *
     * @param legId The leg to get dependencies for
     * @returns Array of DownstreamDependency entries
     */
    getDirectDownstream(legId: LegId): DownstreamDependency[];
    /**
     * Update a leg's actual arrival time and propagate changes downstream
     *
     * When an upstream leg's actual arrival changes, this method:
     * 1. Updates the leg's metadata
     * 2. Computes new transfer times for all downstream legs
     * 3. Flags downstream legs for recomputation
     *
     * @param legId The leg that was updated
     * @param actualArrival Epoch ms of actual arrival (or undefined if on time/cancelled)
     * @param newDelayMinutes New delay in minutes (or original if not changing)
     */
    updateLegActualArrival(legId: LegId, actualArrival: number | undefined, newDelayMinutes: number): {
        updatedLegs: LegId[];
        recomputeIds: LegId[];
    };
    /**
     * Recompute connection feasibility for a set of legs
     *
     * This should be called after upstream legs have been updated.
     * It recomputes P(make_next_leg) for all affected connection legs
     * using the ConnectionAgent with updated arrival distributions.
     *
     * @param arrivalDistributionProvider Function that provides arrival distribution for a leg
     * @param connectionAgent The ConnectionAgent instance
     * @param legIds Leg IDs to recompute
     * @returns Map of legId -> recomputed ConnectionOutput
     */
    recomputeConnections(arrivalDistributionProvider: (legId: LegId) => Promise<{
        medianMinutes: number;
        p10Minutes: number;
        p90Minutes: number;
    }>, connectionAgent: {
        run: (input: {
            arrivalDistribution: {
                medianMinutes: number;
                p10Minutes: number;
                p90Minutes: number;
            };
            airportMinConnectionTime: number;
            terminalTransferMinutes: number;
            boardingCutoffMinutes: number;
            nextDepartureTime: string;
            requiresImmigration: boolean;
        }) => Promise<{
            pMakeNextLeg: number;
            connectionRisk: string;
            requiredBufferMinutes: number;
            recommendation: string;
            rationale: string;
        }>;
    }, minConnectionMinutes: number, legIds: LegId[]): Promise<Map<LegId, {
        pMakeNextLeg: number;
        connectionRisk: string;
    }>>;
    /**
     * Get the minimum connection time required for a leg based on its type
     *
     * @param legId The leg to check
     * @returns Minimum connection time in minutes
     */
    getMinConnectionMinutes(legId: LegId): number;
    /**
     * Get all legs that need recomputation after an upstream change
     *
     * @param changedLegId The leg whose arrival changed
     * @returns Leg IDs that need full recomputation
     */
    getAffectedLegs(changedLegId: LegId): {
        directDependents: LegId[];
        transitiveDependents: LegId[];
        all: LegId[];
    };
}
//# sourceMappingURL=multi-leg-dependency-graph.d.ts.map