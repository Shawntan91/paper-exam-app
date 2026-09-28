const textContent = `
Part I Writing (30 minutes)
Write an essay on education...

Part II Reading Comprehension
Directions: Questions 21 to 23 are based on the following passage. Choose the best answers.

Passage One
Artificial intelligence is rapidly transforming global industry. Researchers are developing new foundation models to assist scientists and doctors. Education systems must evolve to help students adapt.

21. What is the topic of the text?
A) Artificial intelligence and global transformation.
B) The total decline of scientific research.
C) High costs of traditional education.
D) Banning digital algorithms worldwide.

22. According to the text, why are models being developed?
A. To assist scientists and doctors in their work.
B. To replace all human doctors in hospitals.
C. To stop technological evolution completely.
D. To eliminate scientific publications.

23. What should education systems do?
[A] Evolve to help students adapt.
[B] Discontinue computer training.
[C] Return to 19th-century methods.
[D] Discourage digital literacy.

Part III Translation
Translate the following sentence...
`;

const boundary = "----WebKitFormBoundary7MA4YWxkTrZu0gW";
const body = 
  `--${boundary}\r\n` +
  `Content-Disposition: form-data; name="file"; filename="CET4_Reading_Test.txt"\r\n` +
  `Content-Type: text/plain\r\n\r\n` +
  textContent + `\r\n` +
  `--${boundary}--\r\n`;

fetch("http://localhost:3000/api/parse", {
  method: "POST",
  headers: {
    "Content-Type": `multipart/form-data; boundary=${boundary}`,
  },
  body: body,
})
  .then(res => res.json())
  .then(data => {
    console.log("Response status:", data.error ? "ERROR: " + data.error : "SUCCESS");
    console.log("Questions parsed:", data.questions?.length);
    if (data.questions && data.questions.length === 3) {
      console.log("✓ API Parse Endpoint successfully parsed English Reading document with passage!");
      console.log("First question passage title:", data.questions[0].passageTitle);
      console.log("First question content:", data.questions[0].content);
      console.log("First question option A:", data.questions[0].options.A);
    } else {
      console.error("API response details:", JSON.stringify(data, null, 2));
      process.exit(1);
    }
  })
  .catch(err => {
    console.error("Fetch error:", err);
    process.exit(1);
  });