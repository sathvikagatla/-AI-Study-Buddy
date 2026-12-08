import crypto from 'crypto';
import { DEMO_EMAIL, hashPassword, type UserRow } from './auth.ts';
import { db } from './db.ts';
import type { DocumentChunk, ExamPrepGuide, QuizQuestion, StructuredSummary } from './gemini.ts';

function id(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function isoDaysOffset(daysOffset: number, hour = 14): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  d.setUTCHours(hour, 15, 0, 0);
  return d.toISOString();
}

function dateDaysOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

function buildDemoChunks(pages: Array<{ page: number; text: string }>): {
  fullText: string;
  chunks: DocumentChunk[];
  wordCount: number;
} {
  const fullText = pages.map((p) => `[Page ${p.page}]\n${p.text}`).join('\n\n');
  const chunks: DocumentChunk[] = pages.map((p, idx) => ({
    index: idx,
    page: p.page,
    text: p.text,
  }));
  const wordCount = fullText.split(/\s+/).filter(Boolean).length;
  return { fullText, chunks, wordCount };
}

export function ensureDemoUser(): UserRow {
  const existing = db.prepare('SELECT * FROM users WHERE email = ?').get(DEMO_EMAIL) as
    | UserRow
    | undefined;

  if (existing) {
    const docCount = db
      .prepare('SELECT COUNT(*) AS cnt FROM documents WHERE user_id = ?')
      .get(existing.id) as { cnt: number };
    if (docCount.cnt === 0) {
      seedDemoDataForUser(existing.id);
    }
    return existing;
  }

  const userId = 'usr_demo_student';
  const randomSecret = crypto.randomBytes(24).toString('hex');
  const { hash, salt } = hashPassword(randomSecret);
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO users (
      id, name, email, password_hash, password_salt, academic_level, preferred_subjects,
      avatar_url, theme, notifications_enabled, study_reminders_enabled, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, '', 'light', 1, 1, ?, ?)`
  ).run(
    userId,
    'Ananya Verma',
    DEMO_EMAIL,
    hash,
    salt,
    'Undergraduate',
    JSON.stringify([
      'Operating Systems',
      'Database Management Systems',
      'Data Structures & Algorithms',
      'Computer Networks',
    ]),
    now,
    now
  );

  seedDemoDataForUser(userId);
  return db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow;
}

export function resetDemoData(userId: string): void {
  db.prepare('DELETE FROM messages WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM conversations WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM summaries WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM quiz_attempts WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM quizzes WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM exam_guides WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM flashcards WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM flashcard_decks WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM study_tasks WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM study_sessions WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM documents WHERE user_id = ?').run(userId);
  seedDemoDataForUser(userId);
}

function seedDemoDataForUser(userId: string): void {
  // --------------------------------------------------------------------------
  // 1. Sample Study Documents (Multi-page, Chunk-Indexed for Grounded Q&A)
  // --------------------------------------------------------------------------
  const osDoc = buildDemoChunks([
    {
      page: 1,
      text: 'Operating Systems — Unit 3: Deadlocks & Virtual Memory.\n\n1. Introduction to Deadlocks\nA deadlock is a permanent blocking state in a multiprogramming system where a set of processes are each waiting for an event or resource that can only be released by another process in the same set. Because no process can proceed, system throughput drops for all affected tasks.',
    },
    {
      page: 2,
      text: '2. The Four Necessary Coffman Conditions for Deadlock\nDeadlock can arise if and only if all four of the following conditions hold simultaneously:\n(1) Mutual Exclusion: At least one resource must be held in a non-shareable mode; only one process at a time can use the resource.\n(2) Hold and Wait: A process is holding at least one allocated resource while waiting to acquire additional resources currently held by other processes.\n(3) No Preemption: Resources cannot be forcibly taken away from a process; they can only be released voluntarily after the process completes its task.\n(4) Circular Wait: There exists a closed chain of waiting processes {P0, P1, ..., Pn} such that P0 waits for a resource held by P1, P1 waits for P2, and Pn waits for P0.',
    },
    {
      page: 3,
      text: '3. Deadlock Avoidance and Banker’s Algorithm\nProposed by Edsger Dijkstra, the Banker’s Algorithm avoids deadlock by checking whether granting a resource request leaves the system in a Safe State. A state is safe if there exists at least one safe sequence <P1, P2, ..., Pn> where every process can obtain its maximum remaining need from currently available resources plus resources released by earlier processes. Key matrices: Available[m], Max[n][m], Allocation[n][m], and Need[i][j] = Max[i][j] - Allocation[i][j]. Safety check complexity is O(m * n^2).',
    },
    {
      page: 4,
      text: '4. Virtual Memory and Demand Paging\nVirtual memory separates logical memory perceived by a programmer from physical RAM. In Demand Paging, pages are loaded into physical frames only when referenced during execution. Each page table entry carries a valid-invalid bit: valid (v) means the page is in memory; invalid (i) indicates either an illegal address or a page still on secondary disk, triggering a Page Fault trap to the OS.',
    },
    {
      page: 5,
      text: '5. Translation Lookaside Buffer (TLB) and Effective Access Time\nThe TLB is a small, high-speed hardware associative cache storing recent virtual-to-physical page translations. Effective Access Time (EAT) = alpha * (t_tlb + t_mem) + (1 - alpha) * (t_tlb + 2 * t_mem), where alpha is the TLB hit ratio, t_tlb is TLB lookup latency, and t_mem is main memory access time.',
    },
    {
      page: 6,
      text: '6. Page Replacement Algorithms and Thrashing\nWhen memory frames are full and a page fault occurs, the OS selects a victim frame:\n- FIFO: Replaces the oldest page in memory; simple but suffers from Belady’s Anomaly (more frames can increase page faults).\n- Optimal (OPT): Replaces the page not used for the longest period in the future; lowest possible fault rate, used as theoretical benchmark.\n- LRU (Least Recently Used): Approximates Optimal by replacing the page unused for the longest time in the past; stack algorithm, free from Belady’s Anomaly.\nThrashing happens when a process spends more time paging than executing instructions due to insufficient working-set frames.',
    },
  ]);

  const dbmsDoc = buildDemoChunks([
    {
      page: 1,
      text: 'Database Management Systems — Normalization & Transactions.\n\n1. Functional Dependencies and Anomalies\nPoorly structured relational schemas cause insertion, deletion, and update anomalies because facts about multiple entities are mixed inside one table. A functional dependency X -> Y states that two tuples sharing the same value for determinant X must also share the same value for attribute Y.',
    },
    {
      page: 2,
      text: '2. Normal Forms (1NF, 2NF, 3NF, BCNF)\n- First Normal Form (1NF): Every column holds atomic (indivisible) values; no repeating groups or multi-valued cells.\n- Second Normal Form (2NF): In 1NF and contains no partial dependency (no non-prime attribute depends on only a proper subset of a composite candidate key).\n- Third Normal Form (3NF): In 2NF and contains no transitive dependency of a non-prime attribute on a candidate key (for every non-trivial X -> A, either X is a superkey or A is a prime attribute).\n- Boyce-Codd Normal Form (BCNF): Stronger than 3NF; for every non-trivial functional dependency X -> Y, X must be a superkey. BCNF guarantees lossless-join decomposition, though dependency preservation is not always possible.',
    },
    {
      page: 3,
      text: '3. Transaction Management and ACID Properties\nA database transaction is a logical unit of work that must obey ACID properties:\n- Atomicity: All operations of a transaction succeed together or none take effect (enforced via undo/redo write-ahead logs).\n- Consistency: Execution transforms the database from one valid state satisfying all integrity constraints to another valid state.\n- Isolation: Concurrent transactions execute without exposing intermediate uncommitted updates to one another.\n- Durability: Once committed, changes survive system crashes through non-volatile logging.',
    },
    {
      page: 4,
      text: '4. Concurrency Control and Two-Phase Locking (2PL)\nConflict serializability ensures a concurrent schedule produces the same result as some serial order, verified by checking for cycles in a precedence graph. Two-Phase Locking (2PL) guarantees conflict serializability by dividing each transaction into a Growing Phase (locks may be acquired, none released) and a Shrinking Phase (locks may be released, none acquired). Strict 2PL holds all exclusive locks until commit or abort, preventing cascading rollbacks.',
    },
  ]);

  const dsaDoc = buildDemoChunks([
    {
      page: 1,
      text: 'Data Structures & Algorithms — Graph Algorithms & Dynamic Programming.\n\n1. Graph Representations and Traversals\nGraphs G = (V, E) are represented via Adjacency Matrix (O(V^2) space, O(1) edge lookup) or Adjacency List (O(V + E) space, ideal for sparse graphs). Breadth-First Search (BFS) uses a FIFO queue and finds shortest paths in unweighted graphs in O(V + E). Depth-First Search (DFS) uses recursion or an explicit stack for topological sorting, cycle detection, and strongly connected components.',
    },
    {
      page: 2,
      text: '2. Dijkstra’s Shortest Path Algorithm\nDijkstra’s algorithm computes single-source shortest paths on graphs with non-negative edge weights. Using a binary min-heap priority queue, time complexity is O((V + E) log V). At each step, the algorithm greedily extracts the unvisited vertex u with minimum tentative distance and relaxes every outgoing edge (u, v): if dist[u] + w(u, v) < dist[v], update dist[v]. Negative edge weights violate Dijkstra’s greedy invariant—use Bellman-Ford (O(VE)) instead.',
    },
    {
      page: 3,
      text: '3. Dynamic Programming Principles\nDynamic Programming (DP) optimizes recursive problems exhibiting two properties: Optimal Substructure (optimal solution combines optimal solutions to subproblems) and Overlapping Subproblems (identical subproblems are recomputed repeatedly).\n- Top-Down Memoization: Recursive function caching results in a lookup table.\n- Bottom-Up Tabulation: Iterative table-filling from base cases upward, often enabling space optimization.',
    },
    {
      page: 4,
      text: '4. Classical 0/1 Knapsack Recurrence\nGiven n items with weights w[i] and values v[i] and capacity W, define dp[i][c] as the maximum value using the first i items within capacity c.\nRecurrence: dp[i][c] = dp[i-1][c] if w[i] > c, else max(dp[i-1][c], v[i] + dp[i-1][c - w[i]]).\nTime Complexity: O(nW); Space can be reduced to O(W) using a 1D array iterated backwards from W down to w[i].',
    },
  ]);

  const osDocId = id('doc');
  const dbmsDocId = id('doc');
  const dsaDocId = id('doc');

  const insertDoc = db.prepare(
    `INSERT INTO documents (
      id, user_id, file_name, file_size, page_count, word_count, extracted_text, chunks_json, status, ocr_note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ready', '', ?)`
  );

  insertDoc.run(
    osDocId,
    userId,
    'Operating_Systems_Unit3_Deadlocks_Memory.pdf',
    428600,
    6,
    osDoc.wordCount,
    osDoc.fullText,
    JSON.stringify(osDoc.chunks),
    isoDaysOffset(-4, 10)
  );
  insertDoc.run(
    dbmsDocId,
    userId,
    'DBMS_Normalization_Transactions_Notes.pdf',
    315400,
    4,
    dbmsDoc.wordCount,
    dbmsDoc.fullText,
    JSON.stringify(dbmsDoc.chunks),
    isoDaysOffset(-3, 15)
  );
  insertDoc.run(
    dsaDocId,
    userId,
    'DSA_Graph_Algorithms_Dynamic_Programming.pdf',
    289100,
    4,
    dsaDoc.wordCount,
    dsaDoc.fullText,
    JSON.stringify(dsaDoc.chunks),
    isoDaysOffset(-1, 11)
  );

  // --------------------------------------------------------------------------
  // 2. Sample AI Tutor Conversations
  // --------------------------------------------------------------------------
  const convId = id('conv');
  db.prepare(
    `INSERT INTO conversations (id, user_id, title, mode, created_at, updated_at)
     VALUES (?, ?, ?, 'beginner', ?, ?)`
  ).run(
    convId,
    userId,
    'Explain Dijkstra’s algorithm with Python code',
    isoDaysOffset(-2, 16),
    isoDaysOffset(-2, 16)
  );

  const insertMsg = db.prepare(
    `INSERT INTO messages (id, conversation_id, user_id, role, content, mode, created_at)
     VALUES (?, ?, ?, ?, ?, 'beginner', ?)`
  );
  insertMsg.run(
    id('msg'),
    convId,
    userId,
    'user',
    'Explain Dijkstra’s shortest path algorithm like I am learning graphs for the first time, with a short Python example.',
    isoDaysOffset(-2, 16)
  );
  insertMsg.run(
    id('msg'),
    convId,
    userId,
    'assistant',
    `### Intuition: Finding the Fastest Driving Route

Imagine you are navigating a city road map where every road has a positive travel time in minutes. **Dijkstra’s algorithm** finds the shortest travel time from your starting intersection to every other intersection.

### Step-by-Step Mechanism
1. **Initialize distances**: Set your starting node’s distance to \`0\` and every other node to infinity (\`∞\`).
2. **Pick the closest unvisited node**: Use a **min-heap (priority queue)** to always expand the node with the smallest known distance so far.
3. **Relax outgoing edges**: For each neighbor, check whether going through the current node yields a shorter path. If so, update its distance and push it into the priority queue.
4. **Repeat** until the priority queue is empty.

\`\`\`python
import heapq

def dijkstra(graph, start):
    dist = {node: float('inf') for node in graph}
    dist[start] = 0
    pq = [(0, start)]

    while pq:
        curr_d, u = heapq.heappop(pq)
        if curr_d > dist[u]:
            continue
        for v, weight in graph[u]:
            new_d = curr_d + weight
            if new_d < dist[v]:
                dist[v] = new_d
                heapq.heappush(pq, (new_d, v))
    return dist
\`\`\`

### Important Caveat
Dijkstra’s algorithm assumes **non-negative edge weights**. If a graph contains negative weights, use **Bellman-Ford** instead.

### Quick Summary
- Always expands the closest unvisited vertex using a min-heap.
- Runs in **O((V + E) log V)** time with an adjacency list.
- Fails on negative edge weights because finalized distances could later shrink.`,
    isoDaysOffset(-2, 16)
  );

  // --------------------------------------------------------------------------
  // 3. Sample Structured Summaries
  // --------------------------------------------------------------------------
  const osSummary: StructuredSummary = {
    topicHeading: 'Operating Systems — Deadlocks & Virtual Memory',
    overview:
      'Covers the four necessary Coffman conditions for deadlock, safe-state avoidance via Banker’s Algorithm, demand paging mechanics, TLB access latency, and page replacement strategies.',
    mainConcepts: [
      'Deadlock occurs only when Mutual Exclusion, Hold & Wait, No Preemption, and Circular Wait hold simultaneously.',
      'Banker’s Algorithm tests whether granting a resource request preserves a safe execution sequence.',
      'Demand paging loads pages lazily on page faults, using a hardware TLB cache to accelerate virtual-to-physical translation.',
      'LRU approximates Optimal replacement without suffering from Belady’s Anomaly.',
    ],
    definitions: [
      {
        term: 'Safe State',
        definition:
          'A resource allocation state in which the OS can find at least one ordering of processes allowing all to finish without deadlock.',
      },
      {
        term: 'Page Fault',
        definition:
          'A hardware trap raised when a process accesses a valid virtual page whose valid-invalid bit indicates it is not currently in physical RAM.',
      },
      {
        term: 'Thrashing',
        definition:
          'Severe performance degradation when a process spends more time swapping pages between disk and RAM than executing instructions.',
      },
    ],
    keyPoints: [
      'Breaking any single Coffman condition prevents deadlock structurally.',
      'FIFO page replacement is vulnerable to Belady’s Anomaly; LRU and Optimal are stack algorithms and immune to it.',
      'High TLB hit ratios dramatically reduce effective memory access time.',
    ],
    examples: [
      'If TLB lookup takes 10 ns, RAM takes 100 ns, and TLB hit ratio is 90%, EAT = 0.9*(110) + 0.1*(210) = 120 ns.',
      'Two threads locking Mutex A and Mutex B in opposite orders create a classic Circular Wait deadlock.',
    ],
    formulas: [
      'Need[i][j] = Max[i][j] - Allocation[i][j]',
      'EAT = alpha * (t_tlb + t_mem) + (1 - alpha) * (t_tlb + 2 * t_mem)',
    ],
    quickRevision: [
      'Memorize all 4 Coffman conditions and how each can be broken.',
      'Practice one 3-process Banker’s Algorithm safety table by hand.',
      'Compare FIFO vs LRU vs OPT fault counts on a 3-frame reference string.',
    ],
  };

  db.prepare(
    `INSERT INTO summaries (id, user_id, document_id, title, source_type, summary_type, content_json, created_at)
     VALUES (?, ?, ?, ?, 'document', 'exam', ?, ?)`
  ).run(id('sum'), userId, osDocId, osSummary.topicHeading, JSON.stringify(osSummary), isoDaysOffset(-3, 18));

  // --------------------------------------------------------------------------
  // 4. Sample Quizzes & Real Attempts
  // --------------------------------------------------------------------------
  const osQuestions: QuizQuestion[] = [
    {
      id: 'q_1',
      type: 'mcq',
      question: 'Which of the following is NOT one of the four Coffman conditions required for deadlock?',
      options: ['Mutual Exclusion', 'Hold and Wait', 'Preemptive Scheduling', 'Circular Wait'],
      correctIndex: 2,
      explanation:
        'Deadlock requires No Preemption, not Preemptive Scheduling. Preempting resources actually breaks deadlock.',
      topicTag: 'Deadlocks',
    },
    {
      id: 'q_2',
      type: 'mcq',
      question: 'In Banker’s Algorithm, how is the remaining Need matrix computed for process i and resource j?',
      options: [
        'Allocation[i][j] - Max[i][j]',
        'Max[i][j] - Allocation[i][j]',
        'Available[j] + Allocation[i][j]',
        'Max[i][j] + Available[j]',
      ],
      correctIndex: 1,
      explanation: 'Need equals the maximum declared demand minus the resources already allocated to that process.',
      topicTag: 'Banker’s Algorithm',
    },
    {
      id: 'q_3',
      type: 'mcq',
      question: 'Which page replacement algorithm can exhibit Belady’s Anomaly when more physical frames are added?',
      options: ['Optimal (OPT)', 'Least Recently Used (LRU)', 'First-In First-Out (FIFO)', 'Stack-based Replacement'],
      correctIndex: 2,
      explanation: 'FIFO is not a stack algorithm and can suffer more page faults when allocated additional frames.',
      topicTag: 'Virtual Memory',
    },
    {
      id: 'q_4',
      type: 'true_false',
      question: 'A Translation Lookaside Buffer (TLB) is a hardware cache used to speed up virtual-to-physical page address translation.',
      options: ['True', 'False'],
      correctIndex: 0,
      explanation: 'The TLB caches recent page table entries so most memory translations avoid an extra main-memory lookup.',
      topicTag: 'TLB & Paging',
    },
    {
      id: 'q_5',
      type: 'mcq',
      question: 'What primary symptom characterizes thrashing in a virtual memory system?',
      options: [
        'CPU spends most time executing user threads with zero page faults',
        'System spends more time swapping pages than executing instructions',
        'TLB hit ratio reaches 100%',
        'Disk I/O queues remain permanently idle',
      ],
      correctIndex: 1,
      explanation: 'Thrashing occurs when active processes lack enough frames for their working set, triggering constant paging.',
      topicTag: 'Thrashing',
    },
  ];

  const dbmsQuestions: QuizQuestion[] = [
    {
      id: 'q_1',
      type: 'mcq',
      question: 'Which normal form eliminates partial functional dependencies on a composite primary key?',
      options: ['1NF', '2NF', '3NF', 'BCNF'],
      correctIndex: 1,
      explanation: '2NF requires 1NF plus elimination of partial dependencies of non-prime attributes on composite keys.',
      topicTag: 'Normalization',
    },
    {
      id: 'q_2',
      type: 'mcq',
      question: 'In BCNF, for every non-trivial functional dependency X -> Y, what must X be?',
      options: ['A foreign key', 'A non-prime attribute', 'A superkey', 'A composite attribute'],
      correctIndex: 2,
      explanation: 'BCNF strictly requires the determinant X of every non-trivial functional dependency to be a superkey.',
      topicTag: 'BCNF',
    },
    {
      id: 'q_3',
      type: 'mcq',
      question: 'Which ACID property guarantees that a committed transaction persists even after a power failure?',
      options: ['Atomicity', 'Consistency', 'Isolation', 'Durability'],
      correctIndex: 3,
      explanation: 'Durability ensures committed writes survive crashes via non-volatile logs and storage.',
      topicTag: 'ACID Properties',
    },
    {
      id: 'q_4',
      type: 'true_false',
      question: 'Strict Two-Phase Locking (Strict 2PL) holds exclusive locks until the transaction commits or aborts to prevent cascading rollbacks.',
      options: ['True', 'False'],
      correctIndex: 0,
      explanation: 'Holding write locks until commit ensures no other transaction reads uncommitted dirty data.',
      topicTag: 'Concurrency Control',
    },
    {
      id: 'q_5',
      type: 'mcq',
      question: 'How is conflict serializability of a schedule tested?',
      options: [
        'Counting the number of SELECT statements',
        'Checking whether the precedence (serialization) graph is acyclic',
        'Sorting transactions alphabetically',
        'Verifying all tables are in 1NF',
      ],
      correctIndex: 1,
      explanation: 'A schedule is conflict-serializable if and only if its precedence graph contains no directed cycles.',
      topicTag: 'Serializability',
    },
  ];

  const osQuizId = id('quiz');
  const dbmsQuizId = id('quiz');
  db.prepare(
    `INSERT INTO quizzes (id, user_id, document_id, title, subject, difficulty, question_type, questions_json, created_at)
     VALUES (?, ?, ?, ?, ?, 'medium', 'mixed', ?, ?)`
  ).run(
    osQuizId,
    userId,
    osDocId,
    'Operating Systems — Deadlocks & Memory (Medium · 5 Qs)',
    'Operating Systems',
    JSON.stringify(osQuestions),
    isoDaysOffset(-3, 19)
  );
  db.prepare(
    `INSERT INTO quizzes (id, user_id, document_id, title, subject, difficulty, question_type, questions_json, created_at)
     VALUES (?, ?, ?, ?, ?, 'medium', 'mixed', ?, ?)`
  ).run(
    dbmsQuizId,
    userId,
    dbmsDocId,
    'DBMS — Normalization & Transactions (Medium · 5 Qs)',
    'Database Management Systems',
    JSON.stringify(dbmsQuestions),
    isoDaysOffset(-1, 17)
  );

  const insertAttempt = db.prepare(
    `INSERT INTO quiz_attempts (id, quiz_id, user_id, answers_json, score, total_questions, percentage, performance_level, duration_seconds, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertAttempt.run(
    id('att'),
    osQuizId,
    userId,
    JSON.stringify({ q_1: 2, q_2: 0, q_3: 2, q_4: 0, q_5: 2 }),
    3,
    5,
    60,
    'Developing Progress',
    210,
    isoDaysOffset(-3, 20)
  );
  insertAttempt.run(
    id('att'),
    osQuizId,
    userId,
    JSON.stringify({ q_1: 2, q_2: 1, q_3: 2, q_4: 0, q_5: 1 }),
    5,
    5,
    100,
    'Excellent Mastery',
    165,
    isoDaysOffset(-2, 11)
  );
  insertAttempt.run(
    id('att'),
    dbmsQuizId,
    userId,
    JSON.stringify({ q_1: 1, q_2: 2, q_3: 3, q_4: 0, q_5: 0 }),
    4,
    5,
    80,
    'Strong Understanding',
    190,
    isoDaysOffset(-1, 18)
  );

  // --------------------------------------------------------------------------
  // 5. Sample Exam Preparation Guide
  // --------------------------------------------------------------------------
  const examGuide: ExamPrepGuide = {
    subject: 'Database Management Systems',
    unit: 'Unit 2 — Relational Normalization & Transaction Control',
    disclaimer:
      'AI-generated practice questions are designed to strengthen conceptual preparation and are not guaranteed to appear in any examination.',
    twoMarkQuestions: [
      {
        question: 'Define functional dependency with an example.',
        answer:
          'A functional dependency X -> Y holds on relation R if whenever two tuples agree on attribute set X, they also agree on Y. Example: StudentID -> StudentName.',
      },
      {
        question: 'Distinguish between 3NF and BCNF.',
        answer:
          'In 3NF, X -> A is allowed if X is a superkey OR A is a prime attribute. BCNF removes the prime-attribute exception and strictly requires X to be a superkey.',
      },
      {
        question: 'What is a cascading rollback?',
        answer:
          'A situation where aborting one uncommitted transaction forces dependent transactions that read its dirty writes to also roll back.',
      },
    ],
    fiveMarkQuestions: [
      {
        question: 'Explain the ACID properties of database transactions with a banking transfer example.',
        keyPoints: [
          'Atomicity: debit and credit both commit or both roll back.',
          'Consistency: total sum across accounts stays invariant.',
          'Isolation: concurrent balance checks do not see half-completed transfers.',
          'Durability: confirmed transfer survives server restarts via WAL.',
        ],
        answer:
          'When transferring ₹5,000 from Account A to Account B, Atomicity ensures neither account loses or duplicates money on crash. Consistency guarantees account invariants hold before and after. Isolation prevents concurrent reads from seeing an intermediate state where ₹5,000 is missing. Durability writes commit records to non-volatile storage so the transfer persists permanently.',
      },
    ],
    tenMarkQuestions: [
      {
        question: 'Explain 1NF, 2NF, 3NF, and BCNF with step-by-step decomposition of an unnormalized relation.',
        structure: [
          'Define anomalies caused by redundant schemas',
          'Walk through 1NF atomic attributes',
          'Eliminate partial dependencies for 2NF',
          'Eliminate transitive dependencies for 3NF and verify BCNF determinants',
          'Discuss lossless-join vs dependency-preserving trade-offs',
        ],
        detailedAnswer:
          'Normalization systematically decomposes relations to eliminate update, insertion, and deletion anomalies while preserving data integrity. Starting from 1NF (atomic values), 2NF removes partial dependencies on composite keys, 3NF removes transitive dependencies of non-key attributes, and BCNF enforces that every non-trivial determinant is a superkey. Always verify lossless-join using common superkey intersections during decomposition.',
      },
    ],
    importantDefinitions: [
      { term: 'Candidate Key', definition: 'A minimal superkey that uniquely identifies each tuple in a relation.' },
      { term: 'Precedence Graph', definition: 'A directed graph of conflicting operations used to verify conflict serializability.' },
    ],
    frequentlyTestableConcepts: [
      'Finding candidate keys using attribute closure (X+)',
      'Testing lossless-join decomposition',
      'Drawing precedence graphs for interleaved schedules',
      'Strict 2PL vs Basic 2PL deadlock trade-offs',
    ],
    shortNotes: [
      {
        title: 'Strict Two-Phase Locking (Strict 2PL)',
        content:
          'Transactions acquire locks during the growing phase and hold all exclusive write locks until commit or abort, guaranteeing both conflict serializability and recoverability without cascading aborts.',
      },
    ],
    lastMinuteRevision: [
      'Check every FD left-hand side: is it a superkey? If not, check BCNF vs 3NF.',
      'Remember: No cycle in precedence graph = conflict serializable.',
      'Review Write-Ahead Logging (WAL) rule for Atomicity & Durability.',
    ],
  };

  db.prepare(
    `INSERT INTO exam_guides (id, user_id, document_id, subject, unit, marks_category, content_json, created_at)
     VALUES (?, ?, ?, ?, ?, 'all', ?, ?)`
  ).run(
    id('exm'),
    userId,
    dbmsDocId,
    examGuide.subject,
    examGuide.unit,
    JSON.stringify(examGuide),
    isoDaysOffset(-2, 19)
  );

  // --------------------------------------------------------------------------
  // 6. Sample Flashcard Decks & Cards
  // --------------------------------------------------------------------------
  const deck1Id = id('deck');
  const deck2Id = id('deck');

  db.prepare(
    `INSERT INTO flashcard_decks (id, user_id, document_id, title, subject, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(deck1Id, userId, osDocId, 'OS Deadlocks & Paging Essentials', 'Operating Systems', isoDaysOffset(-3, 14));
  db.prepare(
    `INSERT INTO flashcard_decks (id, user_id, document_id, title, subject, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(deck2Id, userId, dsaDocId, 'Graph & DP Complexity Drill', 'Data Structures & Algorithms', isoDaysOffset(-1, 16));

  const insertCard = db.prepare(
    `INSERT INTO flashcards (id, deck_id, user_id, front, back, difficulty, times_reviewed, last_reviewed_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const deck1Cards = [
    ['What are the 4 Coffman conditions for deadlock?', 'Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait.', 'easy', 3],
    ['What is the time complexity of Banker’s Algorithm safety check?', 'O(m × n²), where m is resource types and n is number of processes.', 'medium', 2],
    ['What causes Belady’s Anomaly in FIFO page replacement?', 'FIFO is not a stack algorithm, so increasing available memory frames can paradoxically cause more page faults on certain reference strings.', 'difficult', 2],
    ['Write the Effective Access Time (EAT) formula with a TLB.', 'EAT = α(t_tlb + t_mem) + (1 − α)(t_tlb + 2·t_mem), where α is TLB hit ratio.', 'medium', 1],
    ['Why does LRU avoid Belady’s Anomaly?', 'LRU satisfies the inclusion property (stack algorithm): pages in k frames are always a subset of pages in k+1 frames.', 'easy', 2],
  ] as const;

  for (const [front, back, diff, rev] of deck1Cards) {
    insertCard.run(id('card'), deck1Id, userId, front, back, diff, rev, isoDaysOffset(-1, 15), isoDaysOffset(-3, 14));
  }

  const deck2Cards = [
    ['What is Dijkstra’s time complexity with a binary min-heap?', 'O((V + E) log V) using an adjacency list representation.', 'easy', 2],
    ['Why does Dijkstra fail with negative edge weights?', 'Once a vertex is popped as finalized, a later negative edge could create a shorter path that Dijkstra never re-evaluates.', 'difficult', 1],
    ['What two properties indicate a problem fits Dynamic Programming?', 'Optimal Substructure and Overlapping Subproblems.', 'easy', 2],
    ['How can 0/1 Knapsack space complexity be reduced from O(nW) to O(W)?', 'Use a single 1D array dp[0..W] and iterate capacity c backwards from W down to w[i] for each item.', 'difficult', 1],
  ] as const;

  for (const [front, back, diff, rev] of deck2Cards) {
    insertCard.run(id('card'), deck2Id, userId, front, back, diff, rev, isoDaysOffset(0, 9), isoDaysOffset(-1, 16));
  }

  // --------------------------------------------------------------------------
  // 7. Sample Non-Overlapping Study Timetable
  // --------------------------------------------------------------------------
  const examDate = dateDaysOffset(9);
  const insertTask = db.prepare(
    `INSERT INTO study_tasks (
      id, user_id, subject, title, topic, scheduled_date, start_time, end_time,
      duration_minutes, priority, difficulty, status, deadline, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const sampleTasks = [
    ['Operating Systems', 'Review Coffman Conditions & Safe States', 'Deadlocks', dateDaysOffset(-1), '17:00', '18:00', 60, 'high', 'medium', 'completed', examDate, 'Solved 2 Banker’s Algorithm matrices.'],
    ['Computer Networks', 'Revise TCP Congestion Control (AIMD)', 'Transport Layer', dateDaysOffset(-1), '18:30', '19:15', 45, 'medium', 'hard', 'pending', examDate, 'Incomplete from yesterday — ready to reschedule.'],
    ['Database Management Systems', 'Practice BCNF vs 3NF Decomposition', 'Normalization', dateDaysOffset(0), '17:00', '18:00', 60, 'high', 'medium', 'completed', examDate, 'Completed 5 schema decomposition exercises.'],
    ['Data Structures & Algorithms', 'Code Dijkstra & Bellman-Ford Edge Cases', 'Shortest Paths', dateDaysOffset(0), '18:15', '19:15', 60, 'high', 'hard', 'pending', examDate, 'Trace negative-cycle detection carefully.'],
    ['Operating Systems', 'LRU vs Optimal Page Replacement Drill', 'Virtual Memory', dateDaysOffset(1), '17:00', '17:50', 50, 'high', 'medium', 'pending', examDate, 'Solve 3 reference string tables.'],
    ['Database Management Systems', 'Precedence Graphs & Strict 2PL Review', 'Transactions', dateDaysOffset(1), '18:10', '19:00', 50, 'medium', 'medium', 'pending', examDate, 'Check conflict-serializability steps.'],
    ['Data Structures & Algorithms', '0/1 Knapsack 1D Space Optimization', 'Dynamic Programming', dateDaysOffset(2), '17:00', '18:00', 60, 'high', 'hard', 'pending', examDate, 'Compare memoization vs tabulation.'],
    ['Operating Systems', 'Timed Mock Quiz & Weak-Area Revision', 'Full Unit 3', dateDaysOffset(3), '17:30', '18:30', 60, 'high', 'medium', 'pending', examDate, 'Target 90%+ accuracy before exam week.'],
  ] as const;

  for (const t of sampleTasks) {
    insertTask.run(
      id('tsk'),
      userId,
      t[0],
      t[1],
      t[2],
      t[3],
      t[4],
      t[5],
      t[6],
      t[7],
      t[8],
      t[9],
      t[10],
      t[11],
      isoDaysOffset(-2, 10),
      isoDaysOffset(0, 9)
    );
  }

  // --------------------------------------------------------------------------
  // 8. Sample Study Sessions (Populates Real Dashboard & Progress Charts)
  // --------------------------------------------------------------------------
  const insertSess = db.prepare(
    `INSERT INTO study_sessions (id, user_id, subject, topic, duration_minutes, session_type, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  const sampleSessions = [
    ['Operating Systems', 'Process Synchronization Basics', 45, 'study', -6],
    ['Database Management Systems', 'ER Modeling & Keys', 50, 'study', -5],
    ['Operating Systems', 'Deadlocks & Coffman Conditions', 65, 'document', -4],
    ['Database Management Systems', '1NF, 2NF, 3NF Normalization', 55, 'document', -3],
    ['Operating Systems', 'Unit 3 Practice Quiz', 25, 'quiz', -3],
    ['Data Structures & Algorithms', 'Dijkstra Shortest Path', 60, 'tutor', -2],
    ['Database Management Systems', 'Exam Prep: ACID & 2PL', 40, 'exam_prep', -2],
    ['Data Structures & Algorithms', 'Dynamic Programming Knapsack', 70, 'document', -1],
    ['Database Management Systems', 'DBMS Normalization Quiz', 30, 'quiz', -1],
    ['Operating Systems', 'Flashcards: Deadlocks & Paging', 25, 'flashcards', 0],
    ['Database Management Systems', 'BCNF Schema Decomposition', 60, 'planned_task', 0],
  ] as const;

  for (const s of sampleSessions) {
    insertSess.run(id('sess'), userId, s[0], s[1], s[2], s[3], isoDaysOffset(s[4], 15));
  }
}
