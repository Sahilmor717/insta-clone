const express = require("express");
const path = require("path");
const fs = require("fs");
const bodyParser = require("body-parser");
const session = require("express-session");
const multer = require("multer");

const app = express();

// Static
app.use(express.static("public"));
app.use("/uploads", express.static("uploads"));

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

// ejs set
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// session set
app.use(session({
  secret: "secret_key",
  resave: false,
  saveUninitialized: false
}));

// multer for image  //callback
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads/");
  },
  filename: function (req, file, cb) {
    const uniqueName = Date.now() + "-" + file.originalname;
    cb(null, uniqueName);
  }
});
const upload = multer({ storage: storage });

// page paths
const loginpage = path.join(__dirname, "public", "login.html");
const signuppage = path.join(__dirname, "public", "signup.html");

//login
app.get("/", (req, res) => {
  if (req.session.username) {
    return res.render("dashboard", { username: req.session.username });
  }
  res.sendFile(loginpage);
});

// signup
app.get("/signup", (req, res) => {
  res.sendFile(signuppage);
});

app.post("/signup", (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).send("Missing data");

  let users = [];
  if (fs.existsSync("user.json")) {
    users = JSON.parse(fs.readFileSync("user.json"));
  }

  const alreadyExist = users.find(u => u.username === username);
  if (alreadyExist) return res.status(409).send("User already exists");

  users.push({ 
    username, 
    password, 
    post: [], 
    stories: [], 
    bio: "", 
    profileImg: "", 
    followers: [], 
    following: [] 
  });

  fs.writeFileSync("user.json", JSON.stringify(users, null, 2));
  res.status(200).send("Registered successfully");
});

// login
app.post("/login", (req, res) => {
  const { username, password } = req.body;
  if (!fs.existsSync("user.json")) return res.status(401).send("No users");

  const users = JSON.parse(fs.readFileSync("user.json"));
  const user = users.find(u => u.username === username && u.password === password);
  if (!user) return res.status(401).send("Invalid credentials");

  req.session.username = username;
  res.render("dashboard", { username });
});

//  middleware
function isAuthenticated(req, res, next) {
  if (req.session.username) return next();
  res.redirect("/");
}

// routes

//for interface 
app.get("/interface", isAuthenticated, (req, res) => {
  const username = req.session.username;
  let posts = [];
  if (fs.existsSync("posts.json")) {
    posts = JSON.parse(fs.readFileSync("posts.json", "utf-8"));
  }
  // sort posts by timestamp new first
  posts.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  res.render("interface", { username, posts });
});

app.get("/explore", isAuthenticated, (req, res) => {
  res.render("explore", { username: req.session.username });
});
app.get("/reels", isAuthenticated, (req, res) => {
  res.render("reels", { username: req.session.username });
});
app.get("/newpost", isAuthenticated, (req, res) => {
  res.render("newpost", { username: req.session.username });
});
app.get("/messenger", isAuthenticated, (req, res) => {
  res.render("messenger", { username: req.session.username });
});
app.get("/notBtn", isAuthenticated, (req, res) => {
  res.render("notification", { username: req.session.username });
});
app.get("/search", isAuthenticated, (req, res) => {
  res.render("search", { username: req.session.username });
});
app.get("/profile", isAuthenticated, (req, res) => {
  const username = req.session.username;
  const users = JSON.parse(fs.readFileSync("user.json", "utf-8"));
  const user = users.find(u => u.username === username);

  if (!user) return res.status(404).send("User not found");

  res.render("profile", {
    username: user.username,
    bio: user.bio || "no bio yet",
    profileImg: user.profileImg || null,
    posts: user.post || [],
    followers: user.followers || [],
    following: user.following || [],
    isOwnProfile: true,
    isFollowing: false
  });
});

//other profile
app.get("/user/:username", isAuthenticated, (req, res) => {
  const currentUser = req.session.username;
  const targetUsername = req.params.username;

  const users = JSON.parse(fs.readFileSync("user.json", "utf-8"));
  const targetUser = users.find(u => u.username === targetUsername);
  const currentUserObj = users.find(u => u.username === currentUser);

  if (!targetUser || !currentUserObj) return res.status(404).send("User not found");
const isFollowing = (currentUserObj.following || []).includes(targetUsername);

  res.render("profile", {
    username: targetUser.username,
    bio: targetUser.bio || "no bio yet",
    profileImg: targetUser.profileImg || null,
    posts: targetUser.post || [],
    followers: targetUser.followers || [],
    following: targetUser.following || [],
    isOwnProfile: currentUser === targetUsername,
    isFollowing
  });
});


// follow Unfollow 
app.post("/toggleFollow", isAuthenticated, (req, res) => {
  const currentUser = req.session.username;
  const targetUser = req.body.target;

  if (currentUser === targetUser) return res.redirect("/profile");
  let users = JSON.parse(fs.readFileSync("user.json", "utf-8"));
  const current = users.find(u => u.username === currentUser);
  const target = users.find(u => u.username === targetUser);
  if (!current || !target) return res.status(404).send("User not found");

  if (!current.following) current.following = [];
  if (!target.followers) target.followers = [];

  // follow/unfollow logic
  if (current.following.includes(targetUser)) {
    current.following = current.following.filter(u => u !== targetUser);
    target.followers = target.followers.filter(u => u !== currentUser);
  } else {
    current.following.push(targetUser);
    target.followers.push(currentUser);
  }

  fs.writeFileSync("user.json", JSON.stringify(users, null, 2));
  res.redirect(`/user/${targetUser}`);
});


// update bio
app.post("/updatebio", isAuthenticated, (req, res) => {
  const { bio } = req.body;
  let users = JSON.parse(fs.readFileSync("user.json", "utf-8"));

  users = users.map(user => {
    if (user.username === req.session.username) {
      user.bio = bio;
    }
    return user;
  });

  fs.writeFileSync("user.json", JSON.stringify(users, null, 2));
  res.redirect("/profile");
});

// Update profile picture
app.post("/updateprofilepic", isAuthenticated, upload.single("profilePic"), (req, res) => {
  const filePath = "/uploads/" + req.file.filename;
  let users = JSON.parse(fs.readFileSync("user.json", "utf-8"));

  users = users.map(user => {
    if (user.username === req.session.username) {
      user.profileImg = filePath;
    }
    return user;
  });

  fs.writeFileSync("user.json", JSON.stringify(users, null, 2));
  res.redirect("/profile");
});

// logout
app.get("/logout", (req, res) => {
  req.session.destroy(err => {
    if (err) return res.status(500).send("Error logging out");
    res.redirect("/");
  });
});

// Upload Image 
app.post("/uploadpost", isAuthenticated, upload.single("image"), (req, res) => {
  const username = req.session.username;
  const image = req.file;

  if (!image) return res.status(400).send("Image file required");

  const post = {
    id: Date.now(),
    username,
    imagePath: "/uploads/" + image.filename,
    timestamp: new Date().toISOString()
  };

  // Save to posts json
  let allPosts = [];
  if (fs.existsSync("posts.json")) {
    allPosts = JSON.parse(fs.readFileSync("posts.json", "utf-8"));
  }
  allPosts.push(post);
  fs.writeFileSync("posts.json", JSON.stringify(allPosts, null, 2));

  // Save user post array in user json
  let users = JSON.parse(fs.readFileSync("user.json", "utf-8"));
  users = users.map(user => {
    if (user.username === username) {
      user.post.push(post);
    }
    return user;
  });
  fs.writeFileSync("user.json", JSON.stringify(users, null, 2));

  res.send(`<h2>Image uploaded successfully!</h2><img src="${post.imagePath}" width="300"/><br><a href="/interface">Go to Interface</a>`);
});

//search
app.get("/searchuser", isAuthenticated, (req, res) => {
  const q = (req.query.q || "").toLowerCase();
  let users = [];
  if (fs.existsSync("user.json")) {
    users = JSON.parse(fs.readFileSync("user.json", "utf-8"));
  }
  const matched = users.filter(u => u.username.toLowerCase().includes(q));
  res.json(matched.map(u => ({
    username: u.username
  })));
});

// Like/unlike post
app.post("/like", isAuthenticated, (req, res) => {
  const username = req.session.username;
  const postId = Number(req.body.postId);
  if (!postId) return res.status(400).send("Post ID required");

  let posts = [];
  if (fs.existsSync("posts.json")) {
    posts = JSON.parse(fs.readFileSync("posts.json", "utf-8"));
  }

  const post = posts.find(p => p.id === postId);
  if (!post) return res.status(404).send("Post not found");

  if (!post.likes) post.likes = [];

  if (post.likes.includes(username)) {
    // Unlike
    post.likes = post.likes.filter(u => u !== username);
  } else {
    // Like
    post.likes.push(username);
  }

  fs.writeFileSync("posts.json", JSON.stringify(posts, null, 2));
  res.json({ likesCount: post.likes.length, liked: post.likes.includes(username) });
});

// Add comment
app.post("/comment", isAuthenticated, (req, res) => {
  const username = req.session.username;
  const { postId, comment } = req.body;
  if (!postId || !comment) return res.status(400).send("Post ID and comment required");

  let posts = [];
  if (fs.existsSync("posts.json")) {
    posts = JSON.parse(fs.readFileSync("posts.json", "utf-8"));
  }

  const post = posts.find(p => p.id === Number(postId));
  if (!post) return res.status(404).send("Post not found");

  if (!post.comments) post.comments = [];
  post.comments.push({ username, comment, timestamp: new Date().toISOString() });

  fs.writeFileSync("posts.json", JSON.stringify(posts, null, 2));
  res.json({ comments: post.comments });
});

// Start server
app.listen(3777, () => {
  console.log("Server running on http://localhost:3777");
});
