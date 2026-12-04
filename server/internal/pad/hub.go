package pad

import "sync"

const defaultSubscriberBuffer = 8

// Hub broadcasts pad snapshots to SSE subscribers without blocking writers.
type Hub struct {
	mu          sync.Mutex
	nextID      uint64
	subscribers map[string]map[uint64]chan Pad
	bufferSize  int
}

func NewHub(bufferSize int) *Hub {
	if bufferSize < 1 {
		bufferSize = defaultSubscriberBuffer
	}
	return &Hub{subscribers: make(map[string]map[uint64]chan Pad), bufferSize: bufferSize}
}

func (h *Hub) Subscribe(pagePath string) (<-chan Pad, func()) {
	h.mu.Lock()
	h.nextID++
	id := h.nextID
	channel := make(chan Pad, h.bufferSize)
	if h.subscribers[pagePath] == nil {
		h.subscribers[pagePath] = make(map[uint64]chan Pad)
	}
	h.subscribers[pagePath][id] = channel
	h.mu.Unlock()

	var once sync.Once
	cancel := func() {
		once.Do(func() {
			h.mu.Lock()
			defer h.mu.Unlock()
			if subscribers := h.subscribers[pagePath]; subscribers != nil {
				if subscribed, ok := subscribers[id]; ok {
					delete(subscribers, id)
					close(subscribed)
				}
				if len(subscribers) == 0 {
					delete(h.subscribers, pagePath)
				}
			}
		})
	}
	return channel, cancel
}

func (h *Hub) Publish(snapshot Pad) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for _, channel := range h.subscribers[snapshot.Path] {
		select {
		case channel <- snapshot:
		default:
			// A slow subscriber only needs the newest complete snapshot.
			select {
			case <-channel:
			default:
			}
			select {
			case channel <- snapshot:
			default:
			}
		}
	}
}
