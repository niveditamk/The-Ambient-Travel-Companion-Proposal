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

// Leg identifier type
export type LegId = string;

// Connection type between legs
export enum ConnectionType {
  DIRECT = 'direct',
  VIA_TRANSFER = 'via_transfer',
  MULTI_LEG = 'multi_leg',
}

// Downstream dependency entry
export interface DownstreamDependency {
  legId: LegId;
  transferMinutes: number; // Minutes needed to transfer
  connectionType: ConnectionType;
  minimumConnectionMinutes: number; // Minimum viable connection time
  riskIfMissed: 'HIGH' | 'MEDIUM' | 'LOW'; // Risk of missing this connection
}

/**
 * Dependency graph for multi-leg itinerary tracking
 * 
 * Maps each leg ID to its downstream dependencies and upstream dependents.
 * When an upstream leg's arrival time changes, all downstream legs
 * are automatically flagged for recomputation.
 */
export class MultiLegDependencyGraph {
  private downstreamMap: Map<LegId, DownstreamDependency[]> = new Map();
  private upstreamMap: Map<LegId, LegId[]> = new Map(); // legId -> list of upstream legIds it depends on
  private legMetadata: Map<LegId, {
    scheduledArrival: number; // epoch ms
    actualArrival?: number; // epoch ms, undefined if not yet arrived
    delayMinutes: number;
    flightNumber: string;
    route: string;
  }> = new Map();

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
  addLeg(
    legId: LegId,
    scheduledArrival: number,
    delayMinutes: number,
    flightNumber: string,
    route: string,
    downstreamDependencies: DownstreamDependency[]
  ): void {
    this.legMetadata.set(legId, {
      scheduledArrival,
      delayMinutes,
      flightNumber,
      route,
    });

    this.downstreamMap.set(legId, downstreamDependencies);

    // Register upstream dependents
    for (const dep of downstreamDependencies) {
      if (!this.upstreamMap.has(dep.legId)) {
        this.upstreamMap.set(dep.legId, []);
      }
      this.upstreamMap.get(dep.legId)!.push(legId);
    }
  }

  /**
   * Get all downstream legs that depend on this leg (directly or transitively)
   * 
   * @param legId The leg to find downstream for
   * @returns Array of leg IDs that are downstream, including transitive dependencies
   */
  getAllDownstream(legId: LegId): LegId[] {
    const result: LegId[] = [];
    const visited = new Set<LegId>();

    const traverse = (id: LegId) => {
      if (visited.has(id)) return;
      visited.add(id);

      const deps = this.downstreamMap.get(id) || [];
      for (const dep of deps) {
        if (!visited.has(dep.legId)) {
          result.push(dep.legId);
          traverse(dep.legId);
        }
      }
    };

    traverse(legId);
    return result;
  }

  /**
   * Get all upstream legs that affect this leg (directly or transitively)
   * 
   * @param legId The leg to find upstream for
   * @returns Array of leg IDs that are upstream, including transitive dependencies
   */
  getAllUpstream(legId: LegId): LegId[] {
    const result: LegId[] = [];
    const visited = new Set<LegId>();

    const traverse = (id: LegId) => {
      if (visited.has(id)) return;
      visited.add(id);

      const upstreams = this.upstreamMap.get(id) || [];
      for (const upstreamId of upstreams) {
        if (!visited.has(upstreamId)) {
          result.push(upstreamId);
          traverse(upstreamId);
        }
      }
    };

    traverse(legId);
    return result;
  }

  /**
   * Get direct downstream dependencies for a leg
   * 
   * @param legId The leg to get dependencies for
   * @returns Array of DownstreamDependency entries
   */
  getDirectDownstream(legId: LegId): DownstreamDependency[] {
    return this.downstreamMap.get(legId) || [];
  }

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
  updateLegActualArrival(
    legId: LegId,
    actualArrival: number | undefined,
    newDelayMinutes: number
  ): { updatedLegs: LegId[]; recomputeIds: LegId[] } {
    const metadata = this.legMetadata.get(legId);
    if (!metadata) {
      return { updatedLegs: [], recomputeIds: [] };
    }

    // Update metadata
    metadata.actualArrival = actualArrival;
    metadata.delayMinutes = newDelayMinutes || metadata.delayMinutes;

    // Propagate downstream
    const recomputeIds: LegId[] = [];
    const visited = new Set<LegId>();
    visited.add(legId);

    const propagate = (id: LegId) => {
      const deps = this.downstreamMap.get(id) || [];

      for (const dep of deps) {
        const depLegId = dep.legId;
        if (visited.has(depLegId)) continue;
        visited.add(depLegId);

        // Compute new available time for this downstream leg
        const depMetadata = this.legMetadata.get(depLegId);
        if (!depMetadata) continue;

        // Available time = boarding start - actual arrival of upstream
        // Boarding starts approx 30 min before departure
        const upstreamActual = actualArrival ?? Date.now();
        const upstreamDelay = newDelayMinutes ?? metadata.delayMinutes;

        // Original available time with original arrival
        const originalAvailable = Math.max(0, 
          30 - (metadata.delayMinutes ?? 0) // 30 min before departure
        );

        // New available time with actual arrival
        const minutesSinceScheduled = (upstreamActual - metadata.scheduledArrival) / 60000;
        const newAvailable = Math.max(0, 
          30 - (minutesSinceScheduled - metadata.scheduledArrival / 60000) // simplified
        );

        // Flag for recomputation if available time changed significantly
        const timeChanged = Math.abs(newAvailable - originalAvailable) > 5; // > 5 min change

        if (timeChanged) {
          recomputeIds.push(depLegId);
        }

        // Continue propagation
        propagate(depLegId);
      }
    };

    propagate(legId);

    // Also add all downstream leg IDs for full recomputation tracking
    const allDownstream = this.getAllDownstream(legId);
    recomputeIds.push(...allDownstream.filter(id => !visited.has(id)));

    return { updatedLegs: [legId], recomputeIds: [...new Set(recomputeIds)] };
  }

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
  async recomputeConnections(
    arrivalDistributionProvider: (legId: LegId) => Promise<{
      medianMinutes: number;
      p10Minutes: number;
      p90Minutes: number;
    }>,
    connectionAgent: {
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
    },
    minConnectionMinutes: number,
    legIds: LegId[]
  ): Promise<Map<LegId, { pMakeNextLeg: number; connectionRisk: string }>> {
    const results = new Map<LegId, { pMakeNextLeg: number; connectionRisk: string }>();

    for (const legId of legIds) {
      const arrivalDist = await arrivalDistributionProvider(legId);

      const result = await connectionAgent.run({
        arrivalDistribution: arrivalDist,
        airportMinConnectionTime: minConnectionMinutes,
        terminalTransferMinutes: 10,
        boardingCutoffMinutes: 15,
        nextDepartureTime: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(), // 2h from now
        requiresImmigration: false,
      });

      results.set(legId, {
        pMakeNextLeg: result.pMakeNextLeg,
        connectionRisk: result.connectionRisk,
      });
    }

    return results;
  }

  /**
   * Get the minimum connection time required for a leg based on its type
   * 
   * @param legId The leg to check
   * @returns Minimum connection time in minutes
   */
  getMinConnectionMinutes(legId: LegId): number {
    const metadata = this.legMetadata.get(legId);
    if (!metadata) return 45; // default

    // Use airport-specific or default
    return metadata.delayMinutes > 60 ? 60 : 45;
  }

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
  } {
    const directDependents = this.getAllDownstream(changedLegId);
    const transitiveDependents = this.getAllDownstream(changedLegId).filter(
      id => !directDependents.includes(id)
    );
    const all = [...directDependents, ...transitiveDependents];

    return { directDependents, transitiveDependents, all };
  }
}

