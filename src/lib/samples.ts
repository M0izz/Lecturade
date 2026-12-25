import { LectureGraphSchema, type LectureGraph } from "@/lib/schemas";

const neuralNetworksRaw: LectureGraph = {
  title: "Intro to Neural Networks",
  sourceType: "text",
  nodes: [
    {
      id: "perceptron",
      title: "The Perceptron",
      summary:
        "A single artificial neuron computes a weighted sum of inputs plus a bias, then decides whether to fire.",
      prerequisiteIds: [],
      masteryStatus: "unplayed",
      games: {
        conceptClash: [
          {
            term: "Weight",
            definition: "Learnable multiplier controlling how strongly an input influences the neuron",
          },
          {
            term: "Bias",
            definition: "Learnable offset shifting the activation threshold left or right",
          },
          {
            term: "Dot Product",
            definition: "Sum of element-wise products between inputs and weights",
          },
          {
            term: "Linear Boundary",
            definition: "Straight hyperplane separating classes in input feature space",
          },
        ],
        mythBuster: [
          {
            statement:
              "A single perceptron can solve any boolean function, including XOR, with zero hidden layers.",
            flawedSegment: "including XOR, with zero hidden layers",
            explanation:
              "XOR is not linearly separable; a single-layer perceptron can only represent linear decision boundaries.",
            fixOptions: [
              "only linearly separable functions like AND or OR",
              "any polynomial curve of degree three",
              "all continuous functions without activation",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "Weights in a perceptron stay fixed at initialization while only the bias updates during training.",
            flawedSegment: "stay fixed at initialization while only the bias updates",
            explanation:
              "Both weights and bias are learnable parameters adjusted from prediction errors.",
            fixOptions: [
              "are deleted after the first epoch",
              "update alongside the bias in response to errors",
              "must always sum to exactly 1.0",
            ],
            correctFixIndex: 1,
          },
          {
            statement:
              "Removing the bias term lets a neuron shift its threshold freely away from the origin.",
            flawedSegment: "shift its threshold freely away from the origin",
            explanation:
              "Without a bias term, the decision hyperplane is forced to pass through the origin.",
            fixOptions: [
              "forces the decision boundary through the origin",
              "doubles the learning rate automatically",
              "eliminates the need for input features",
            ],
            correctFixIndex: 0,
          },
        ],
        bossFight: [
          {
            scenario:
              "You build a spam filter with one perceptron using word counts. A bias of 0 forces all boundary lines through (0, 0).",
            question: "What happens if you add a learnable bias parameter b?",
            options: [
              "The hyperplane can translate away from the origin",
              "The network automatically gains hidden layers",
              "Input features are normalized to unit length",
              "Weights become strictly non-negative",
            ],
            correctIndex: 0,
          },
          {
            scenario:
              "Input x = [2, -1], weights w = [3, 4], and bias b = -1.",
            question: "What is the pre-activation score z = w·x + b?",
            options: ["1", "2", "5", "9"],
            correctIndex: 0,
          },
          {
            scenario:
              "A single perceptron achieves 100% accuracy on AND and OR gates, but stalls near 50% on XOR.",
            question: "Why does it fail on XOR?",
            options: [
              "The learning rate is too small",
              "XOR is not linearly separable",
              "Bias terms only work on 3D inputs",
              "Perceptrons cannot take binary inputs",
            ],
            correctIndex: 1,
          },
        ],
      },
    },
    {
      id: "activation-functions",
      title: "Activation Functions",
      summary:
        "Non-linear activation functions like ReLU and Sigmoid allow stacked layers to approximate complex curves instead of collapsing into one linear layer.",
      prerequisiteIds: ["perceptron"],
      masteryStatus: "unplayed",
      games: {
        conceptClash: [
          {
            term: "ReLU",
            definition: "Outputs max(0, z), keeping positive signals linear and zeroing negatives",
          },
          {
            term: "Sigmoid",
            definition: "Squashes any real number smoothly into the (0, 1) probability range",
          },
          {
            term: "Non-linearity",
            definition: "Property preventing stacked layers from collapsing into one matrix multiply",
          },
          {
            term: "Vanishing Gradient",
            definition: "Tiny derivatives in saturated regions that stall early-layer updates",
          },
        ],
        mythBuster: [
          {
            statement:
              "Stacking ten linear layers without activation functions learns much richer curves than a single linear layer.",
            flawedSegment: "learns much richer curves than a single linear layer",
            explanation:
              "A product of linear transformations is still linear, so stacking them collapses to a single matrix.",
            fixOptions: [
              "collapses mathematically into one equivalent linear layer",
              "turns the network into a recurrent memory cell",
              "prevents weights from ever becoming negative",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "Sigmoid outputs values centered at zero with constant gradient 1 across all positive inputs.",
            flawedSegment: "centered at zero with constant gradient 1 across all positive inputs",
            explanation:
              "Sigmoid outputs (0, 1) and saturates at extreme values where its derivative approaches zero.",
            fixOptions: [
              "squashes outputs into (0, 1) and saturates at extremes",
              "outputs integers between -10 and 10",
              "has an undefined derivative everywhere",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "ReLU suffers from dying neurons when inputs stay strictly positive during training.",
            flawedSegment: "when inputs stay strictly positive during training",
            explanation:
              "Dying ReLU happens when a neuron's pre-activation stays negative, giving zero output and zero gradient.",
            fixOptions: [
              "when pre-activations stay negative and yield zero gradient",
              "whenever batch size exceeds 32",
              "only in the final softmax layer",
            ],
            correctFixIndex: 0,
          },
        ],
        bossFight: [
          {
            scenario:
              "A deep 12-layer classifier uses Sigmoid in every hidden layer, and layers 1–4 barely change weights after 50 epochs.",
            question: "What is the most likely culprit?",
            options: [
              "Vanishing gradients from saturated Sigmoid units",
              "ReLU dead neurons in layer 1",
              "Missing bias in the output layer",
              "Softmax overflow on binary labels",
            ],
            correctIndex: 0,
          },
          {
            scenario:
              "You need to output class probabilities over 5 mutually exclusive categories.",
            question: "Which output activation pairs naturally with multi-class probabilities?",
            options: ["ReLU", "Step function", "Softmax", "Linear identity"],
            correctIndex: 2,
          },
          {
            scenario:
              "A hidden neuron receives z = -3.5 and uses ReLU(z) = max(0, z).",
            question: "What are its output and local derivative?",
            options: [
              "Output 0, derivative 0",
              "Output -3.5, derivative 1",
              "Output 0.5, derivative 0.25",
              "Output 3.5, derivative -1",
            ],
            correctIndex: 0,
          },
        ],
      },
    },
    {
      id: "forward-propagation",
      title: "Forward Propagation",
      summary:
        "Data flows layer by layer through matrix multiplications and activations to produce a model prediction.",
      prerequisiteIds: ["perceptron", "activation-functions"],
      masteryStatus: "unplayed",
      games: {
        conceptClash: [
          {
            term: "Forward Pass",
            definition: "Computing layer activations sequentially from input features to output",
          },
          {
            term: "Hidden Layer",
            definition: "Intermediate representation layer between raw inputs and final predictions",
          },
          {
            term: "Batch Matrix",
            definition: "2D tensor stacking multiple examples for vectorized parallel computation",
          },
          {
            term: "Logits",
            definition: "Raw unnormalized scores produced right before final probability scaling",
          },
        ],
        mythBuster: [
          {
            statement:
              "During forward propagation, the network updates all weight matrices at each intermediate layer.",
            flawedSegment: "updates all weight matrices at each intermediate layer",
            explanation:
              "Forward propagation only computes activations and predictions; weight updates happen after backpropagation.",
            fixOptions: [
              "computes activations without modifying weights",
              "discards all intermediate activations immediately",
              "runs backward from output to input",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "Vectorizing a mini-batch changes the mathematical prediction compared to running one sample at a time.",
            flawedSegment: "changes the mathematical prediction",
            explanation:
              "Batch matrix multiplication computes the exact same per-sample function in parallel on hardware.",
            fixOptions: [
              "computes the same per-sample outputs much faster",
              "averages all input samples into one vector",
              "skips activation functions on odd rows",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "Logits must always sum to 1 before passing into Softmax.",
            flawedSegment: "must always sum to 1 before passing into Softmax",
            explanation:
              "Logits are unconstrained real numbers; Softmax exponentiates and normalizes them to sum to 1.",
            fixOptions: [
              "can be any real numbers before Softmax normalizes them",
              "must be strictly negative integers",
              "are identical to one-hot target labels",
            ],
            correctFixIndex: 0,
          },
        ],
        bossFight: [
          {
            scenario:
              "Input batch X has shape (32, 128) and layer 1 weight matrix W1 has shape (128, 64).",
            question: "What is the output shape of X @ W1?",
            options: ["(32, 64)", "(64, 32)", "(128, 64)", "(32, 128)"],
            correctIndex: 0,
          },
          {
            scenario:
              "You inspect activations during training and notice memory usage rises with network depth.",
            question: "Why must forward pass activations be cached during training?",
            options: [
              "Backpropagation needs them to compute parameter gradients",
              "The GPU cannot run Softmax without caching inputs",
              "Weights are overwritten by activations",
              "Validation accuracy requires replaying batches",
            ],
            correctIndex: 0,
          },
          {
            scenario:
              "Your inference server only runs predictions and never computes gradients.",
            question: "What optimization is safe at inference time?",
            options: [
              "Disable activation caching (no-grad mode)",
              "Remove all bias vectors",
              "Set all weights to zero",
              "Replace Softmax with ReLU",
            ],
            correctIndex: 0,
          },
        ],
      },
    },
    {
      id: "loss-functions",
      title: "Loss Functions",
      summary:
        "Loss functions quantify how wrong predictions are compared to ground truth, giving optimization a single scalar target to minimize.",
      prerequisiteIds: ["forward-propagation"],
      masteryStatus: "unplayed",
      games: {
        conceptClash: [
          {
            term: "MSE",
            definition: "Mean squared error penalizing large continuous regression residuals quadratically",
          },
          {
            term: "Cross-Entropy",
            definition: "Classification loss strongly penalizing confident wrong class probabilities",
          },
          {
            term: "Scalar Objective",
            definition: "Single number summarizing model error across a batch for differentiation",
          },
          {
            term: "Overconfidence Penalty",
            definition: "Sharp logarithmic spike when predicted probability near 0 meets true label 1",
          },
        ],
        mythBuster: [
          {
            statement:
              "Classification accuracy can be plugged directly into gradient descent as a smooth differentiable loss.",
            flawedSegment: "smooth differentiable loss",
            explanation:
              "Accuracy uses argmax/thresholding, creating flat zero gradients almost everywhere.",
            fixOptions: [
              "non-differentiable step metric, so smooth cross-entropy is used instead",
              "identical to mean squared error",
              "only defined for regression targets",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "Cross-entropy assigns a smaller penalty when a model is 99% confident in the wrong class than 51% confident.",
            flawedSegment: "smaller penalty when a model is 99% confident in the wrong class",
            explanation:
              "Because -log(p) explodes as p approaches 0, confident wrong predictions incur huge cross-entropy loss.",
            fixOptions: [
              "much larger penalty as true-class probability nears 0",
              "zero loss whenever probabilities sum to 1",
              "constant penalty regardless of confidence",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "A training loss of 0.0 guarantees the model will achieve 100% accuracy on unseen test data.",
            flawedSegment: "guarantees the model will achieve 100% accuracy on unseen test data",
            explanation:
              "Near-zero training loss can reflect memorization (overfitting) rather than generalization.",
            fixOptions: [
              "can still overfit and perform poorly on unseen test data",
              "means learning rate must be increased",
              "proves the dataset contains no labels",
            ],
            correctFixIndex: 0,
          },
        ],
        bossFight: [
          {
            scenario:
              "You are training a neural network to predict house prices in dollars.",
            question: "Which loss function fits continuous regression best?",
            options: [
              "Mean Squared Error (MSE)",
              "Categorical Cross-Entropy",
              "Accuracy percentage",
              "Cosine token perplexity",
            ],
            correctIndex: 0,
          },
          {
            scenario:
              "True label is class A, and your classifier predicts p(A) = 0.01.",
            question: "How does Cross-Entropy behave on this mistake?",
            options: [
              "Produces a large positive loss (-log 0.01)",
              "Produces negative loss to reward exploration",
              "Clips the gradient to 0",
              "Squares 0.01 to produce 0.0001",
            ],
            correctIndex: 0,
          },
          {
            scenario:
              "Training loss drops steadily from 2.1 to 0.05, while validation loss drops to 0.4 and then climbs to 1.3.",
            question: "What does this divergence indicate?",
            options: [
              "Overfitting to the training set",
              "Broken forward propagation",
              "Gradient vanishing in the output layer",
              "Incorrectly normalized test labels",
            ],
            correctIndex: 0,
          },
        ],
      },
    },
    {
      id: "backpropagation",
      title: "Backpropagation",
      summary:
        "Backpropagation applies the calculus chain rule backward from the loss to compute every parameter's exact gradient efficiently.",
      prerequisiteIds: ["loss-functions"],
      masteryStatus: "unplayed",
      games: {
        conceptClash: [
          {
            term: "Chain Rule",
            definition: "Multiplying local derivatives along computation paths from output back to parameters",
          },
          {
            term: "Gradient",
            definition: "Vector of partial derivatives showing how loss changes with each weight",
          },
          {
            term: "Upstream Gradient",
            definition: "Derivative flowing backward into a node from later layers",
          },
          {
            term: "Computation Graph",
            definition: "Directed graph of operations enabling automatic reverse-mode differentiation",
          },
        ],
        mythBuster: [
          {
            statement:
              "Backpropagation is the optimization algorithm that chooses the learning rate and steps the weights.",
            flawedSegment: "chooses the learning rate and steps the weights",
            explanation:
              "Backpropagation computes gradients via the chain rule; an optimizer like SGD or Adam updates the weights.",
            fixOptions: [
              "computes gradients, while an optimizer updates the weights",
              "replaces the need for a loss function",
              "randomly perturbs weights without derivatives",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "Computing gradients separately for each weight via finite differences is faster than backpropagation in deep networks.",
            flawedSegment: "faster than backpropagation",
            explanation:
              "Finite differences require one forward pass per parameter, whereas backprop gets all gradients in one backward pass.",
            fixOptions: [
              "orders of magnitude slower than one backward pass",
              "only works with ReLU activations",
              "requires zero floating-point multiplications",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "At a multiplication gate z = x * y, the local gradient with respect to x equals x itself.",
            flawedSegment: "equals x itself",
            explanation:
              "The partial derivative of x * y with respect to x is y (it swaps inputs!).",
            fixOptions: [
              "equals the other input y",
              "is always 1",
              "equals x + y",
            ],
            correctFixIndex: 0,
          },
        ],
        bossFight: [
          {
            scenario:
              "In a computation graph, z = x * y with x = 3, y = 5, and upstream gradient dL/dz = 2.",
            question: "What is the gradient dL/dx flowing back to x?",
            options: ["10", "6", "5", "2"],
            correctIndex: 0,
          },
          {
            scenario:
              "You forget to call zero_grad() before the next training batch.",
            question: "What happens during backward()?",
            options: [
              "New gradients accumulate onto old gradients from prior batches",
              "The loss becomes NaN immediately",
              "Weights reset to initialization",
              "Forward propagation skips the hidden layers",
            ],
            correctIndex: 0,
          },
          {
            scenario:
              "A model has 10 million parameters.",
            question: "How many backward passes are needed per batch to get all 10 million gradients?",
            options: [
              "1 backward pass",
              "10 million backward passes",
              "1 per hidden layer",
              "2 passes (one for weights, one for biases)",
            ],
            correctIndex: 0,
          },
        ],
      },
    },
    {
      id: "gradient-descent",
      title: "Gradient Descent",
      summary:
        "Optimizers use computed gradients and a learning rate to iteratively step weights downhill toward lower loss.",
      prerequisiteIds: ["backpropagation"],
      masteryStatus: "unplayed",
      games: {
        conceptClash: [
          {
            term: "Learning Rate",
            definition: "Step-size hyperparameter scaling how far weights move opposite the gradient",
          },
          {
            term: "Mini-Batch SGD",
            definition: "Updating weights using noisy gradient estimates from small data slices",
          },
          {
            term: "Momentum",
            definition: "Exponentially averaged velocity smoothing noisy updates across steps",
          },
          {
            term: "Adam",
            definition: "Adaptive optimizer tracking both first and second gradient moments per parameter",
          },
        ],
        mythBuster: [
          {
            statement:
              "Gradient descent adds the gradient directly to each weight to climb toward the minimum loss.",
            flawedSegment: "adds the gradient directly to each weight",
            explanation:
              "The gradient points uphill, so gradient descent subtracts learning_rate * gradient.",
            fixOptions: [
              "subtracts learning_rate * gradient to move downhill",
              "multiplies weights by the gradient squared",
              "only updates weights when loss increases",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "Setting the learning rate as large as possible always makes convergence faster and smoother.",
            flawedSegment: "always makes convergence faster and smoother",
            explanation:
              "Too large a learning rate overshoots the valley and causes loss to oscillate or diverge to infinity.",
            fixOptions: [
              "can overshoot minima and cause training to diverge",
              "reduces memory usage of mini-batches",
              "eliminates the need for backpropagation",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "Mini-batch gradient descent is strictly worse than full-dataset batch descent because noise can never help optimization.",
            flawedSegment: "noise can never help optimization",
            explanation:
              "Mild mini-batch noise enables rapid updates and often helps escape sharp local minima or saddle points.",
            fixOptions: [
              "noise often helps escape saddle points and speeds up training",
              "full-batch descent requires no GPU memory",
              "mini-batches never compute unbiased gradient estimates",
            ],
            correctFixIndex: 0,
          },
        ],
        bossFight: [
          {
            scenario:
              "Training loss spikes from 1.8 to 420.5 to NaN within 15 iterations.",
            question: "What is the best first adjustment?",
            options: [
              "Lower the learning rate (or add gradient clipping)",
              "Increase the learning rate 10x",
              "Remove the validation split",
              "Replace Cross-Entropy with Accuracy",
            ],
            correctIndex: 0,
          },
          {
            scenario:
              "A weight w = 2.0 has gradient dL/dw = 0.5 and learning rate lr = 0.1.",
            question: "What is the updated weight after one vanilla SGD step?",
            options: ["1.95", "2.05", "1.50", "2.50"],
            correctIndex: 0,
          },
          {
            scenario:
              "Your loss curve decreases smoothly, then plateaus just above a gentle valley floor.",
            question: "Which technique helps settle into the minimum cleanly?",
            options: [
              "Cosine or step learning-rate decay",
              "Zeroing out momentum mid-epoch",
              "Doubling the batch loss",
              "Removing activation functions",
            ],
            correctIndex: 0,
          },
        ],
      },
    },
  ],
  edges: [
    { id: "e-perceptron-activation", source: "perceptron", target: "activation-functions" },
    { id: "e-perceptron-forward", source: "perceptron", target: "forward-propagation" },
    { id: "e-activation-forward", source: "activation-functions", target: "forward-propagation" },
    { id: "e-forward-loss", source: "forward-propagation", target: "loss-functions" },
    { id: "e-loss-backprop", source: "loss-functions", target: "backpropagation" },
    { id: "e-backprop-gd", source: "backpropagation", target: "gradient-descent" },
  ],
};

const httpRestRaw: LectureGraph = {
  title: "HTTP & REST APIs",
  sourceType: "text",
  nodes: [
    {
      id: "request-response",
      title: "Request-Response Cycle",
      summary:
        "Clients send structured HTTP requests over TCP/TLS and wait for servers to return status, headers, and an optional body.",
      prerequisiteIds: [],
      masteryStatus: "unplayed",
      games: {
        conceptClash: [
          {
            term: "Client",
            definition: "Initiator such as a browser or mobile app sending an HTTP request",
          },
          {
            term: "Request Line",
            definition: "Opening line carrying method, target path, and HTTP version",
          },
          {
            term: "Payload Body",
            definition: "Optional JSON, form, or binary data sent after the blank header line",
          },
          {
            term: "TLS Handshake",
            definition: "Cryptographic negotiation securing HTTPS traffic before HTTP bytes flow",
          },
        ],
        mythBuster: [
          {
            statement:
              "In HTTP, the server routinely opens unprompted requests to push arbitrary REST updates to idle clients.",
            flawedSegment: "routinely opens unprompted requests",
            explanation:
              "Standard HTTP is client-initiated request-response; server push needs WebSockets, SSE, or polling.",
            fixOptions: [
              "responds only when a client initiates a request",
              "uses UDP broadcasts for JSON responses",
              "requires a persistent database lock per client",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "Every HTTP GET request must carry a large JSON body describing the query.",
            flawedSegment: "must carry a large JSON body",
            explanation:
              "GET requests pass parameters via path and query string and conventionally avoid request bodies.",
            fixOptions: [
              "uses the URL path and query string rather than a body",
              "cannot include HTTP headers",
              "encrypts the URL method inside cookies",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "HTTPS runs a totally different protocol syntax than HTTP with binary XML envelopes.",
            flawedSegment: "totally different protocol syntax than HTTP",
            explanation:
              "HTTPS is simply standard HTTP transported inside an encrypted TLS connection.",
            fixOptions: [
              "the same HTTP protocol wrapped in TLS encryption",
              "a browser-only extension of FTP",
              "stateless only for POST requests",
            ],
            correctFixIndex: 0,
          },
        ],
        bossFight: [
          {
            scenario:
              "A mobile client fails before sending JSON because the server's certificate expired.",
            question: "Which layer rejected the connection?",
            options: [
              "TLS handshake before HTTP request parsing",
              "REST JSON schema validation",
              "HTTP 404 router lookup",
              "Browser CORS preflight cache",
            ],
            correctIndex: 0,
          },
          {
            scenario:
              "You inspect a raw HTTP/1.1 request and see headers immediately followed by a JSON object with no empty line.",
            question: "Why does the server fail to parse the request?",
            options: [
              "HTTP requires a blank CRLF line separating headers from the body",
              "JSON is forbidden in HTTP/1.1",
              "Headers must appear after the body",
              "Status codes belong inside the request",
            ],
            correctIndex: 0,
          },
          {
            scenario:
              "A dashboard needs live push updates every 200ms from the server without client polling.",
            question: "Why isn't plain REST request-response ideal?",
            options: [
              "Servers cannot initiate new plain HTTP requests to clients",
              "HTTP cannot transfer JSON arrays",
              "REST only supports XML responses",
              "Query strings expire after 100ms",
            ],
            correctIndex: 0,
          },
        ],
      },
    },
    {
      id: "http-methods",
      title: "HTTP Methods & Idempotency",
      summary:
        "Methods express intent (GET, POST, PUT, PATCH, DELETE) and define safety and idempotency guarantees for retries.",
      prerequisiteIds: ["request-response"],
      masteryStatus: "unplayed",
      games: {
        conceptClash: [
          {
            term: "Safe Method",
            definition: "Read-only operation like GET that does not alter server state",
          },
          {
            term: "Idempotent",
            definition: "Repeating the same request multiple times leaves server state identical",
          },
          {
            term: "POST",
            definition: "Non-idempotent method commonly creating a new resource or triggering an action",
          },
          {
            term: "PUT",
            definition: "Idempotent full replacement of a target resource at a known URI",
          },
        ],
        mythBuster: [
          {
            statement:
              "POST is idempotent, so retrying a payment POST request three times creates at most one charge.",
            flawedSegment: "POST is idempotent",
            explanation:
              "POST is NOT idempotent by spec; safe retries require idempotency keys or PUT.",
            fixOptions: [
              "POST is non-idempotent unless guarded by an idempotency key",
              "GET creates duplicate records on retry",
              "DELETE cannot be called twice safely",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "PATCH always replaces the entire resource and requires every field to be resent.",
            flawedSegment: "replaces the entire resource and requires every field",
            explanation:
              "PATCH applies partial updates to specific fields, whereas PUT replaces the full representation.",
            fixOptions: [
              "applies a partial update to selected fields",
              "is identical to GET with a body",
              "only works on binary file uploads",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "DELETE is unsafe to retry on flaky networks because it is never idempotent.",
            flawedSegment: "never idempotent",
            explanation:
              "DELETE is idempotent: deleting an item once or twice results in the item being absent.",
            fixOptions: [
              "idempotent in final server state even if the second call returns 404",
              "safe and read-only like HEAD",
              "identical to POST /undo",
            ],
            correctFixIndex: 0,
          },
        ],
        bossFight: [
          {
            scenario:
              "A mobile app times out on POST /orders and blindly retries twice, charging the customer three times.",
            question: "Which engineering fix prevents duplicate orders on retry?",
            options: [
              "Send an Idempotency-Key header checked by the server",
              "Switch the endpoint to GET /orders",
              "Remove the Content-Type header",
              "Return 200 OK before saving to the database",
            ],
            correctIndex: 0,
          },
          {
            scenario:
              "You only want to update a user's displayName without overwriting their email or avatar.",
            question: "Which HTTP method fits best?",
            options: ["PATCH", "PUT", "GET", "HEAD"],
            correctIndex: 0,
          },
          {
            scenario:
              "A crawler pre-fetches links automatically.",
            question: "Why should state-changing actions like 'Delete Account' never use GET?",
            options: [
              "GET is assumed safe, so prefetches or link previews could trigger deletions",
              "GET requests cannot return 200 OK",
              "Browsers block GET URLs longer than 10 characters",
              "GET forces TLS renegotiation",
            ],
            correctIndex: 0,
          },
        ],
      },
    },
    {
      id: "status-codes",
      title: "Status Code Families",
      summary:
        "3-digit response codes tell clients instantly whether requests succeeded (2xx), redirected (3xx), failed client-side (4xx), or crashed server-side (5xx).",
      prerequisiteIds: ["request-response"],
      masteryStatus: "unplayed",
      games: {
        conceptClash: [
          {
            term: "201 Created",
            definition: "Success status confirming a new resource was created on the server",
          },
          {
            term: "401 vs 403",
            definition: "Unauthenticated (missing/bad credentials) vs authenticated but lacking permission",
          },
          {
            term: "429 Too Many Requests",
            definition: "Client exceeded rate limits and should back off before retrying",
          },
          {
            term: "503 Service Unavailable",
            definition: "Temporary server overload or maintenance error safe to retry with backoff",
          },
        ],
        mythBuster: [
          {
            statement:
              "Returning HTTP 200 OK with { error: 'Not Found' } follows clean REST semantics for failed lookups.",
            flawedSegment: "follows clean REST semantics for failed lookups",
            explanation:
              "Clients, caches, and monitoring rely on 4xx/5xx status codes—not 200 OK—to detect failures.",
            fixOptions: [
              "hides failures from HTTP clients and should return 404 Not Found",
              "is required whenever returning JSON",
              "prevents browsers from reading the response body",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "403 Forbidden means the user has not logged in yet and should provide a token.",
            flawedSegment: "has not logged in yet",
            explanation:
              "401 Unauthorized indicates missing or invalid authentication; 403 means authenticated but forbidden.",
            fixOptions: [
              "is known but lacks permission, whereas 401 means unauthenticated",
              "means the URL path does not exist",
              "indicates a server database crash",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "A 400 Bad Request error should be retried immediately in a tight loop without changing the payload.",
            flawedSegment: "retried immediately in a tight loop",
            explanation:
              "4xx indicates a client error (invalid payload/auth); retrying the identical request will keep failing.",
            fixOptions: [
              "fixed client-side rather than blindly retried unchanged",
              "ignored because 4xx means partial success",
              "converted into a GET request automatically",
            ],
            correctFixIndex: 0,
          },
        ],
        bossFight: [
          {
            scenario:
              "A signed-in student tries to open an instructor-only grading endpoint.",
            question: "Which status code should the API return?",
            options: ["403 Forbidden", "401 Unauthorized", "404 Created", "500 Internal Server Error"],
            correctIndex: 0,
          },
          {
            scenario:
              "POST /lectures validates Zod input, inserts a new row, and returns the created record.",
            question: "Which status code best signals resource creation?",
            options: ["201 Created", "204 No Content", "304 Not Modified", "422 Unprocessable Entity"],
            correctIndex: 0,
          },
          {
            scenario:
              "Your API gateway returns 429 Too Many Requests with Retry-After: 5.",
            question: "How should a well-behaved SDK respond?",
            options: [
              "Wait at least 5 seconds before retrying",
              "Immediately send 5 parallel retries",
              "Switch from HTTPS to HTTP",
              "Delete the user's auth token",
            ],
            correctIndex: 0,
          },
        ],
      },
    },
    {
      id: "headers-content",
      title: "Headers & Content Negotiation",
      summary:
        "HTTP headers carry metadata about payload encoding, caching, authentication, and cross-origin rules.",
      prerequisiteIds: ["request-response"],
      masteryStatus: "unplayed",
      games: {
        conceptClash: [
          {
            term: "Content-Type",
            definition: "Header declaring the media format (like application/json) of the body",
          },
          {
            term: "Accept",
            definition: "Client request header listing preferred response media formats",
          },
          {
            term: "Cache-Control",
            definition: "Directives governing if and how long intermediaries or browsers cache responses",
          },
          {
            term: "CORS",
            definition: "Browser policy using Access-Control-Allow-* headers to govern cross-origin calls",
          },
        ],
        mythBuster: [
          {
            statement:
              "CORS headers enforce security inside curl and server-to-server scripts.",
            flawedSegment: "enforce security inside curl and server-to-server scripts",
            explanation:
              "CORS is enforced by web browsers to protect user sessions; curl and backend servers ignore it.",
            fixOptions: [
              "are enforced by browsers, not curl or backend servers",
              "encrypt the JSON payload automatically",
              "replace TLS certificates on localhost",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "Accept tells the server what format the client sent in the request body.",
            flawedSegment: "what format the client sent in the request body",
            explanation:
              "Content-Type describes the body being sent; Accept specifies what response formats the client wants back.",
            fixOptions: [
              "what response formats the client can understand",
              "which database table to query",
              "the maximum TLS version supported",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "Omitting Content-Type: application/json never affects server body parsing.",
            flawedSegment: "never affects server body parsing",
            explanation:
              "Many frameworks skip JSON parsing or reject requests with 415 Unsupported Media Type without Content-Type.",
            fixOptions: [
              "can cause frameworks to skip JSON parsing or return 415",
              "turns GET requests into POST requests",
              "forces browsers to clear cookies",
            ],
            correctFixIndex: 0,
          },
        ],
        bossFight: [
          {
            scenario:
              "Your API works in Postman and curl, but your React app on localhost:3000 fails with a cross-origin error.",
            question: "What is missing on the API response?",
            options: [
              "Access-Control-Allow-Origin and preflight OPTIONS handling",
              "A 201 Created status code",
              "An Accept-Language header from the database",
              "Gzip compression on HTML files",
            ],
            correctIndex: 0,
          },
          {
            scenario:
              "A client sends raw JSON text but sets Content-Type: text/plain, and the API rejects it.",
            question: "Which status code specifically flags a wrong Content-Type?",
            options: [
              "415 Unsupported Media Type",
              "301 Moved Permanently",
              "204 No Content",
              "502 Bad Gateway",
            ],
            correctIndex: 0,
          },
          {
            scenario:
              "An endpoint serves private user bank balances that must never be stored by shared CDN proxies.",
            question: "Which Cache-Control directive protects it?",
            options: [
              "Cache-Control: no-store, private",
              "Cache-Control: public, max-age=86400",
              "Accept: application/pdf",
              "Content-Length: 0",
            ],
            correctIndex: 0,
          },
        ],
      },
    },
    {
      id: "rest-resources",
      title: "REST Resources & URIs",
      summary:
        "REST models domain entities as plural noun URIs manipulated through uniform HTTP verbs rather than RPC action paths.",
      prerequisiteIds: ["http-methods", "status-codes"],
      masteryStatus: "unplayed",
      games: {
        conceptClash: [
          {
            term: "Resource URI",
            definition: "Noun-oriented address identifying a collection or individual item",
          },
          {
            term: "Query Parameters",
            definition: "Key-value pairs after ? used for filtering, sorting, and pagination",
          },
          {
            term: "Cursor Pagination",
            definition: "Stable paging using an opaque pointer instead of shifting page offsets",
          },
          {
            term: "Uniform Interface",
            definition: "Consistent use of standard HTTP methods and status codes across all resources",
          },
        ],
        mythBuster: [
          {
            statement:
              "Idiomatic REST URIs should embed verbs like /api/getAllUsers and /api/deleteUserById.",
            flawedSegment: "embed verbs like /api/getAllUsers and /api/deleteUserById",
            explanation:
              "REST URIs name resources as nouns (/users, /users/42) while HTTP verbs (GET, DELETE) carry the action.",
            fixOptions: [
              "use noun paths (/users/:id) paired with HTTP verbs",
              "avoid URL paths and put routes in headers",
              "always use POST for every operation",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "Filtering a collection like active users requires creating a brand-new endpoint path /users-active-only.",
            flawedSegment: "creating a brand-new endpoint path /users-active-only",
            explanation:
              "Filtering, sorting, and pagination belong cleanly in query parameters like GET /users?status=active.",
            fixOptions: [
              "belongs in query parameters like GET /users?status=active",
              "must be sent via DELETE bodies",
              "violates HTTP/1.1 specifications",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "Returning 100,000 rows unpaginated in one GET response improves mobile API reliability.",
            flawedSegment: "improves mobile API reliability",
            explanation:
              "Unbounded payloads spike latency and memory; pagination keeps responses fast and predictable.",
            fixOptions: [
              "causes timeouts and memory spikes, so collections should be paginated",
              "automatically compresses into 1 KB",
              "is required by REST constraints",
            ],
            correctFixIndex: 0,
          },
        ],
        bossFight: [
          {
            scenario:
              "You are designing endpoints for comments belonging to a specific lecture.",
            question: "Which URI + method fetches comments for lecture 42?",
            options: [
              "GET /lectures/42/comments",
              "POST /getLectureComments?id=42",
              "GET /fetchCommentsForLecture42",
              "PUT /lectures/42/comments",
            ],
            correctIndex: 0,
          },
          {
            scenario:
              "A feed adds new items every second, and offset ?page=2&limit=20 keeps showing duplicate items.",
            question: "What solves shifting-offset duplicates?",
            options: [
              "Cursor-based pagination (?cursor=abc&limit=20)",
              "Changing GET to POST",
              "Removing status codes",
              "Caching 404 responses",
            ],
            correctIndex: 0,
          },
          {
            scenario:
              "DELETE /lectures/42 succeeds and there is no body to return.",
            question: "Which 2xx status code communicates 'success with empty body'?",
            options: ["204 No Content", "201 Created", "206 Partial Content", "302 Found"],
            correctIndex: 0,
          },
        ],
      },
    },
    {
      id: "statelessness-auth",
      title: "Statelessness & Auth",
      summary:
        "REST servers avoid hidden per-client session memory by requiring every request to carry self-contained credentials like Bearer tokens.",
      prerequisiteIds: ["headers-content", "rest-resources"],
      masteryStatus: "unplayed",
      games: {
        conceptClash: [
          {
            term: "Stateless Server",
            definition: "Each request contains all context needed without relying on server RAM sessions",
          },
          {
            term: "Bearer Token",
            definition: "Credential sent in Authorization: Bearer <token> granting API access",
          },
          {
            term: "JWT",
            definition: "Signed token encoding claims verified without central session lookup",
          },
          {
            term: "Horizontal Scaling",
            definition: "Routing any request to any backend instance without sticky sessions",
          },
        ],
        mythBuster: [
          {
            statement:
              "REST statelessness means the application is forbidden from storing any data in a database.",
            flawedSegment: "forbidden from storing any data in a database",
            explanation:
              "Statelessness means no hidden per-client conversation state in server memory between requests; resource state lives in the DB.",
            fixOptions: [
              "stores persistent resource state in databases, not per-client session RAM",
              "deletes all tables after every response",
              "only applies to GET requests",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "JWT payloads are encrypted by default so no one can decode their JSON fields without the secret key.",
            flawedSegment: "encrypted by default so no one can decode their JSON fields",
            explanation:
              "Standard JWS JWTs are Base64URL-encoded and signed for integrity, not encrypted—anyone can read the payload.",
            fixOptions: [
              "signed for integrity, not encrypted, so secrets must never go in claims",
              "invisible inside HTTPS headers",
              "valid forever without expiration",
            ],
            correctFixIndex: 0,
          },
          {
            statement:
              "Sending API secrets in URL query parameters (?apiKey=...) keeps them hidden from browser history and server logs.",
            flawedSegment: "keeps them hidden from browser history and server logs",
            explanation:
              "Query strings are routinely logged by proxies, servers, and browser history; secrets belong in Authorization headers.",
            fixOptions: [
              "exposes them in logs and history, so use Authorization headers instead",
              "automatically hashes them with SHA-256",
              "prevents CORS preflight requests",
            ],
            correctFixIndex: 0,
          },
        ],
        bossFight: [
          {
            scenario:
              "You add a second API server behind a load balancer, and users randomly get logged out whenever requests hit server #2.",
            question: "Why did this happen?",
            options: [
              "Login sessions were stored in server #1's local RAM instead of stateless tokens or shared store",
              "HTTP 200 cannot cross load balancers",
              "TLS certificates only work on one server",
              "GET requests dropped the URL path",
            ],
            correctIndex: 0,
          },
          {
            scenario:
              "A developer puts the user's plaintext database password inside a standard signed JWT claim.",
            question: "Why is this a critical vulnerability?",
            options: [
              "Signed JWTs are Base64-decoded by anyone who intercepts the token",
              "JWTs reject string values longer than 8 characters",
              "Browsers strip JWTs on POST requests",
              "HMAC signatures expire every second",
            ],
            correctIndex: 0,
          },
          {
            scenario:
              "A client sends an expired Bearer JWT to GET /profile.",
            question: "What response should the API return?",
            options: [
              "401 Unauthorized",
              "200 OK with empty user",
              "201 Created",
              "415 Unsupported Media Type",
            ],
            correctIndex: 0,
          },
        ],
      },
    },
  ],
  edges: [
    { id: "e-cycle-methods", source: "request-response", target: "http-methods" },
    { id: "e-cycle-status", source: "request-response", target: "status-codes" },
    { id: "e-cycle-headers", source: "request-response", target: "headers-content" },
    { id: "e-methods-resources", source: "http-methods", target: "rest-resources" },
    { id: "e-status-resources", source: "status-codes", target: "rest-resources" },
    { id: "e-headers-auth", source: "headers-content", target: "statelessness-auth" },
    { id: "e-resources-auth", source: "rest-resources", target: "statelessness-auth" },
  ],
};

export const SAMPLE_LECTURES: Record<string, LectureGraph> = {
  "sample-1": LectureGraphSchema.parse(neuralNetworksRaw),
  "sample-2": LectureGraphSchema.parse(httpRestRaw),
};

export function getSampleLecture(id: string): LectureGraph | null {
  return SAMPLE_LECTURES[id] ?? null;
}
