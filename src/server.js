require("dotenv").config();

const express = require("express");
const app = express();
const bodyParser = require("body-parser");
const cors = require("cors");

const { MongoClient, ServerApiVersion } = require("mongodb");
const port = 3001;
const uri = process.env.MONGODB_URI;

if (!uri) {
  console.error("ERROR: MONGODB_URI is not set in environment variables!");
  process.exit(1);
}

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
});

app.use(bodyParser.json({ limit: "50mb" }));
app.use(bodyParser.urlencoded({ limit: "50mb", extended: true }));
app.use(express.json());
app.use(cors());

async function run() {
  try {
    await client.connect();
    await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } catch (error) {
    console.error("Error connecting to MongoDB:", error);
  }
}
run().catch(console.dir);

// App token for search/album lookups without a Spotify login (same handler as on Vercel)
app.get("/api/spotify-token", require("../api/spotify-token"));
// Share links (/p/<albumId>), same handler Vercel routes in vercel.json
app.get("/p/:album", (req, res) => {
  req.query.album = req.params.album;
  return require("../api/share")(req, res);
});
// Link-preview PNG the share page points og:image at (api/og.js)
app.get("/api/og", require("../api/og"));

app.get("/api/get-user", async (req, res) => {
  const userId = req.query.userId;
  const email = req.query.email;
  const username = req.query.username;
  const account = req.query.account;
  const image = req.query.image;

  try {
    const database = client.db("Cluster0");

    const usersCollection = database.collection("users");
    const existingUser = await usersCollection.findOne({ userId: userId });

    if (existingUser) {
      res.status(200).send(existingUser);
    } else {
      const newUser = {
        userId: userId,
        email: email,
        username: username,
        account: account,
        image: image,
      };

      await usersCollection.insertOne(newUser);
      res.status(201).send(newUser);
    }
  } catch (error) {
    console.error("Error handling user profile:", error);
    res.status(500).send("Internal Server Error");
  }
});

app.post("/api/add-poster", async (req, res) => {
  const { userId, poster } = req.body;

  try {
    const database = client.db("Cluster0");

    const usersCollection = database.collection("users");
    const existingUser = await usersCollection.findOne({ userId: userId });

    if (!existingUser) {
      return res.status(404).send("User not found");
    }

    const updatedUser = {
      ...existingUser,
      posters: [...existingUser.posters, poster],
    };

    await usersCollection.updateOne({ userId: userId }, { $set: updatedUser });
    res.status(201).send("Poster added successfully");
  } catch (error) {
    res.status(500).send("Internal Server Error");
  }
});

app.post("/api/delete-poster", async (req, res) => {
  const { userId, posterId } = req.body;

  try {
    const database = client.db("Cluster0");

    const usersCollection = database.collection("users");
    const existingUser = await usersCollection.findOne({ userId: userId });

    if (!existingUser) {
      return res.status(404).send("User not found");
    }

    const updatedUser = {
      ...existingUser,
      posters: existingUser.posters.filter((poster) => poster.id !== posterId),
    };

    await usersCollection.updateOne({ userId: userId }, { $set: updatedUser });
    res.status(200).send("Poster deleted successfully");
  } catch (error) {
    res.status(500).send("Internal Server Error");
  }
});

app.listen(port, () => {
  console.log(`Server is running at http://localhost:${port}`);
});
