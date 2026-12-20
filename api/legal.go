package main

const legalEdition = "draft-1"

func legalError() error { return bad("Read and confirm the current document before continuing") }
