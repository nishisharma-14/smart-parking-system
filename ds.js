/**
 * Smart Parking Management System - Custom Data Structures
 * This file contains pure JavaScript implementations of a Hash Map, Queue, and Slot Array.
 * It also exports transaction tracing arrays to allow the UI to animate operations.
 */

// Linked List Node for Hash Map Collision Chaining
class HashNode {
    constructor(key, value) {
        this.key = key; // Can be Token (e.g. PKT-12345) or Vehicle Number
        this.value = value; // Vehicle Details Object
        this.next = null;
    }
}

// Custom Hash Map with Chaining Collision Resolution
class ParkingHashMap {
    constructor(capacity = 16) {
        this.capacity = capacity;
        this.buckets = new Array(capacity).fill(null);
        this.size = 0;
    }

    // Custom hash function (djb2 style)
    _hash(key) {
        let hash = 5381;
        const strKey = String(key);
        for (let i = 0; i < strKey.length; i++) {
            hash = ((hash << 5) + hash) + strKey.charCodeAt(i);
        }
        return Math.abs(hash) % this.capacity;
    }

    // Insert or Update key-value pair
    // Returns { bucketIndex, operation: 'insert'|'update', steps: [] }
    put(key, value) {
        const index = this._hash(key);
        const steps = [];
        steps.push(`Hash code computed for "${key}" is ${index}`);

        if (this.buckets[index] === null) {
            this.buckets[index] = new HashNode(key, value);
            this.size++;
            steps.push(`Bucket ${index} was empty. Created first node.`);
            return { bucketIndex: index, operation: 'insert', steps };
        }

        // Traverse linked list in bucket for collision resolution
        steps.push(`Bucket ${index} occupied. Traversing chain...`);
        let current = this.buckets[index];
        let prev = null;

        while (current !== null) {
            steps.push(`Checking node key "${current.key}"`);
            if (current.key === key) {
                current.value = value; // Update
                steps.push(`Key "${key}" matched. Updated value.`);
                return { bucketIndex: index, operation: 'update', steps };
            }
            prev = current;
            current = current.next;
        }

        // Append new node at end (collision resolved by chaining)
        prev.next = new HashNode(key, value);
        this.size++;
        steps.push(`Collision resolved! Appended key "${key}" to bucket ${index} chain.`);
        return { bucketIndex: index, operation: 'insert', steps };
    }

    // Retrieve value by key
    // Returns { value, bucketIndex, steps: [] }
    get(key) {
        const index = this._hash(key);
        const steps = [];
        steps.push(`Hash code computed for "${key}" is ${index}`);

        let current = this.buckets[index];
        if (current === null) {
            steps.push(`Bucket ${index} is empty. Key not found.`);
            return { value: null, bucketIndex: index, steps };
        }

        while (current !== null) {
            steps.push(`Searching bucket ${index}: checking key "${current.key}"`);
            if (current.key === key) {
                steps.push(`Match found in bucket ${index}! Returning record.`);
                return { value: current.value, bucketIndex: index, steps };
            }
            current = current.next;
        }

        steps.push(`Traversed entire chain in bucket ${index}. Key not found.`);
        return { value: null, bucketIndex: index, steps };
    }

    // Remove key-value pair
    // Returns { success: boolean, bucketIndex, steps: [] }
    remove(key) {
        const index = this._hash(key);
        const steps = [];
        steps.push(`Hash code computed for "${key}" is ${index}`);

        let current = this.buckets[index];
        let prev = null;

        if (current === null) {
            steps.push(`Bucket ${index} is empty. Nothing to delete.`);
            return { success: false, bucketIndex: index, steps };
        }

        while (current !== null) {
            if (current.key === key) {
                if (prev === null) {
                    // Node to delete is head of list
                    this.buckets[index] = current.next;
                } else {
                    // Bypass the node
                    prev.next = current.next;
                }
                this.size--;
                steps.push(`Found key "${key}" in bucket ${index}. Removed node.`);
                return { success: true, bucketIndex: index, steps };
            }
            prev = current;
            current = current.next;
        }

        steps.push(`Key "${key}" not found in bucket ${index} chain.`);
        return { success: false, bucketIndex: index, steps };
    }

    // Get all key-value entries as an array
    entries() {
        const result = [];
        for (let i = 0; i < this.capacity; i++) {
            let current = this.buckets[i];
            while (current !== null) {
                result.push({ key: current.key, value: current.value });
                current = current.next;
            }
        }
        return result;
    }
}

// Queue for Vehicle Entry & Exit Logs (FIFO Buffer)
class ParkingQueue {
    constructor(maxSize = 20) {
        this.items = [];
        this.maxSize = maxSize;
        this.frontPointer = 0;
        this.rearPointer = 0;
    }

    enqueue(item) {
        if (this.items.length >= this.maxSize) {
            // Shift queue by dropping the oldest log
            this.items.shift();
            this.frontPointer++;
        }
        this.items.push(item);
        this.rearPointer = this.frontPointer + this.items.length;
        return { enqueueItem: item, front: this.frontPointer, rear: this.rearPointer };
    }

    dequeue() {
        if (this.isEmpty()) return null;
        const item = this.items.shift();
        this.frontPointer++;
        return { dequeueItem: item, front: this.frontPointer, rear: this.rearPointer };
    }

    peek() {
        return this.isEmpty() ? null : this.items[0];
    }

    isEmpty() {
        return this.items.length === 0;
    }

    size() {
        return this.items.length;
    }

    toArray() {
        return [...this.items];
    }
}

// Slots Manager (Array of Slots grouped by vehicle-type zones)
class ParkingSlotArray {
    constructor() {
        // Define zones: A for Car, B for Bike, C for SUV, D for Bus/Truck
        this.slots = [];
        
        // Zone A: Cars (12 slots)
        for (let i = 1; i <= 12; i++) {
            this.slots.push({ id: `A-${String(i).padStart(2, '0')}`, zone: 'A', type: 'Car', status: 'available', vehicle: null });
        }
        // Zone B: Bikes (12 slots)
        for (let i = 1; i <= 12; i++) {
            this.slots.push({ id: `B-${String(i).padStart(2, '0')}`, zone: 'B', type: 'Bike', status: 'available', vehicle: null });
        }
        // Zone C: SUVs (10 slots)
        for (let i = 1; i <= 10; i++) {
            this.slots.push({ id: `C-${String(i).padStart(2, '0')}`, zone: 'C', type: 'SUV', status: 'available', vehicle: null });
        }
        // Zone D: Heavy (Buses/Trucks) (6 slots)
        for (let i = 1; i <= 6; i++) {
            this.slots.push({ id: `D-${String(i).padStart(2, '0')}`, zone: 'D', type: 'Bus', status: 'available', vehicle: null });
        }
    }

    // Get a slot by ID
    getSlot(id) {
        return this.slots.find(s => s.id === id);
    }

    // Finds the next available slot matching the vehicle type
    findNextAvailable(vehicleType) {
        // Map UI Vehicle Types to Zone Types
        // e.g. "Car", "Bike", "SUV", "Bus" (which matches class definitions)
        return this.slots.find(s => s.type === vehicleType && s.status === 'available');
    }

    // Allocate a vehicle to a slot
    allocate(slotId, vehicleData) {
        const slot = this.getSlot(slotId);
        if (slot && slot.status === 'available') {
            slot.status = 'occupied';
            slot.vehicle = vehicleData;
            return true;
        }
        return false;
    }

    // Release a slot
    release(slotId) {
        const slot = this.getSlot(slotId);
        if (slot && slot.status === 'occupied') {
            const vehicle = slot.vehicle;
            slot.status = 'available';
            slot.vehicle = null;
            return vehicle;
        }
        return null;
    }

    // Status counts
    getStats() {
        const total = this.slots.length;
        const occupied = this.slots.filter(s => s.status === 'occupied').length;
        const available = total - occupied;
        return { total, occupied, available };
    }

    // Get slots array
    toArray() {
        return this.slots;
    }
}

// Export for usage in window object (front-end script inclusion)
window.ParkingHashMap = ParkingHashMap;
window.ParkingQueue = ParkingQueue;
window.ParkingSlotArray = ParkingSlotArray;
